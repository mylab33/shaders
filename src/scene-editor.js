import {createScenePreview} from './scene-preview.js?v=scene-loop1';
import {checkAssets, exportScene, newObject, newScene, openScene, validateScene, shapeDimensions, discardUnusedAssets} from './scene-project.js?v=scene-audio1';

import {sampleMotion, advanceSceneLoop} from './scene-motion.js?v=scene-loop1';

const $ = id => document.getElementById(id);
const degrees = ['X', 'Y', 'Z'];

// Fullscreen forces passenger mode without changing the user's checkbox choice.
export function createSceneViewMode(apply, initiallyPassenger = false) {
  let manual = initiallyPassenger, fullscreen = false;
  if (manual) apply(true);
  const isPassenger = () => manual || fullscreen;
  function change(update) {
    const previous = isPassenger();
    update();
    if (isPassenger() !== previous) apply(isPassenger());
  }
  return {
    isPassenger,
    setManual(value) { change(() => {manual = value;}); },
    setFullscreen(value) { change(() => {fullscreen = value;}); }
  };
}

export function initSceneEditor({canvas, checkShader, makeMaterial, alphabetArchive, ai, restore, save}) {
  let project = newScene(), files = new Map(), selected, time = 0, playing = false;
  let active = false, busy = false, restored = false, suggestion, saveQueue = Promise.resolve();
  let editingStep = 1;
  const panel = $('scene-editor');
  const controls = $('scene-controls');
  const inspector = $('scene-object');
  const form = $('scene-object-form');
  const timeline = $('scene-tracks');
  const passenger = $('scene-passenger');

  const preview = createScenePreview({canvas, checkShader, makeMaterial,
    onSelect:select, onTransform(id, patch) {
      if (busy || playing || !id) return;
      changeObject(id, patch).catch(reportError);
    }
  });

  const viewMode = createSceneViewMode(value => preview.setPassenger(value, project.viewer), passenger.checked);

  function report(message, error = false) {
    $('scene-status').textContent = message;
    $('scene-status').dataset.error = String(error);
  }

  function reportError(error) { report(error.message, true); }

  function saveDraft() {
    const snapshot = {project, files};
    saveQueue = saveQueue.catch(() => {}).then(() => save(snapshot));
    saveQueue.catch(error => report('Local scene save failed. ' + error.message, true));
  }

  function commit(next, nextFiles = files) {
    project = next;
    files = nextFiles;
    suggestion = undefined;
    $('scene-proposal').hidden = true;
    saveDraft();
    sync();
  }

  function select(id, step = id === selected ? editingStep : 1) {
    if (busy || playing) return;
    selected = id;
    setStep(step);
    suggestion = undefined;
    $('scene-proposal').hidden = true;
    preview.select(id);
    sync();
  }

  function objectInput(name) { return form.elements.namedItem(name); }

  function setStep(step) {
    editingStep = Math.max(1, Math.min(5, step));
    for (const button of inspector.querySelectorAll('[data-scene-step]')) {
      const active = Number(button.dataset.sceneStep) === editingStep;
      if (active) button.setAttribute('aria-current', 'step');
      else button.removeAttribute('aria-current');
    }
    for (const section of inspector.querySelectorAll('[data-scene-panel]'))
      section.hidden = Number(section.dataset.scenePanel) !== editingStep;
    $('scene-step-prev').disabled = editingStep === 1;
    $('scene-apply-object').textContent = editingStep === 5 ? 'Save object' : 'Save & next';
  }
  for (const button of inspector.querySelectorAll('[data-scene-step]'))
    button.onclick = () => setStep(Number(button.dataset.sceneStep));
  $('scene-step-prev').onclick = () => setStep(editingStep - 1);
  $('scene-objects').onchange = event => {
    if (busy || playing) event.target.value = selected ?? '';
    else select(event.target.value || undefined, 1);
  };

  function validateObjectForm() {
    const invalid = [...form.elements].find(field => field.willValidate && !field.validity.valid);
    if (invalid) {
      const section = invalid.closest('[data-scene-panel]');
      if (section) setStep(Number(section.dataset.scenePanel));
      const details = invalid.closest('details');
      if (details) details.open = true;
      invalid.reportValidity();
      return false;
    }
    if (!objectInput('name').value.trim()) {
      setStep(1);
      objectInput('name').focus();
      report('Enter an object name.', true);
      return false;
    }
    if (currentObject()?.type === 'shape' && objectInput('text').value.trim() && !objectInput('asset').value) {
      setStep(3);
      report('Choose or import an alphabet for your text.', true);
      return false;
    }
    return true;
  }

  function addVector(parent, field, label) {
    const group = document.createElement('fieldset');
    group.className = 'scene-vector';
    const legend = document.createElement('legend');
    legend.textContent = label;
    group.append(legend);
    degrees.forEach((axis, index) => {
      const row = document.createElement('label');
      row.textContent = field === 'dimensions' ? ['Width', 'Height', 'Depth'][index] : axis;
      const input = document.createElement('input');
      input.type = 'number';
      input.step = 'any';
      input.required = true;
      if (field === 'scale' || field === 'dimensions') input.min = '.001';
      if (field === 'dimensions') input.max = '1000';
      input.name = field + index;
      if (field.startsWith('key')) input.id = field + index;
      row.append(input);
      group.append(row);
    });
    parent.append(group);
  }
  addVector($('scene-object-transform'), 'position', 'Position (m)');
  addVector($('scene-object-transform'), 'rotation', 'Rotation (°)');
  addVector($('scene-object-transform'), 'scale', 'Scale');
  addVector($('scene-dimensions'), 'dimensions', 'Dimensions (m)');
  addVector($('scene-key-transform'), 'keyPosition', 'Position (m)');
  addVector($('scene-key-transform'), 'keyRotation', 'Rotation (°)');

  function animationOptions() {
    const type = objectInput('animation').value;
    $('scene-animation-options').hidden = type === 'static';
    $('scene-animation-direction').hidden = type !== 'flow';
  }
  objectInput('animation').onchange = animationOptions;
  objectInput('shape').onchange = () => {
    shapeDimensions(objectInput('shape').value).forEach((v,i) => objectInput('dimensions'+i).value = v);
  };
  function loadKey(object, seconds) {
    const frame = object.keyframes.find(key => key.time === seconds);
    const pose = frame ?? sampleMotion(object, seconds);
    $('scene-key-time').value = seconds;
    $('scene-key-easing').value = frame?.easing ?? 'linear';
    for (const [field, key] of [['position','keyPosition'],['rotation','keyRotation']])
      pose[field].forEach((v,i) => $(key+i).value = v);
  }
  function selectKey(object, seconds) {
    if (playing || busy) return;
    select(object.id, 5);
    time = seconds;
    preview.setEditable(time === 0);
    syncTime();
    loadKey(object, seconds);
  }

  function rowButton(object, className) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = className;
    button.textContent = object.name;
    button.setAttribute('aria-pressed', String(object.id === selected));
    button.onclick = () => select(object.id, className === 'scene-clip' ? 5 : 1);
    return button;
  }

  function sync() {
    $('scene-title').value = project.title;
    $('scene-duration').value = project.duration;
    const range = $('scene-time');
    range.max = project.duration;
    const list = $('scene-objects');
    list.replaceChildren(new Option(project.objects.length ? 'Choose an object' : 'No objects yet', ''),
      ...project.objects.map(object => new Option(object.name, object.id)));
    list.value = selected ?? '';
    list.disabled = project.objects.length === 0;
    $('scene-empty').hidden = Boolean(selected);
    $('scene-empty').textContent = project.objects.length ? 'Choose an object to edit it.' :
      'Add an object to choose its shape, text, animation and movement.';
    timeline.replaceChildren(...project.objects.map(object => {
      const row = document.createElement('div');
      row.className = 'scene-track';
      const button = rowButton(object, 'scene-clip');
      const length = object.end === null && object.type === 'audio' ? 0 :
        (object.end ?? project.duration) - object.start;
      button.dataset.type = object.type;
      button.style.left = (object.start / project.duration * 100) + '%';
      button.style.width = (length / project.duration * 100) + '%';
      button.title = object.name + ' · ' + object.start + ' s';
      row.append(button);
      for (const key of object.keyframes) {
        const marker = document.createElement('button');
        marker.type = 'button';
        marker.className = 'scene-key-marker';
        marker.textContent = '◆';
        marker.style.left = (key.time / project.duration * 100) + '%';
        marker.title = object.name + ' · ' + key.time + ' s';
        marker.setAttribute('aria-label', marker.title + ' keyframe');
        marker.onclick = () => selectKey(object, key.time);
        row.append(marker);
      }
      return row;
    }));
    const object = project.objects.find(item => item.id === selected);
    inspector.hidden = !object;
    if (object) {
      for (const name of ['name', 'text', 'color', 'volume', 'start', 'end', 'enter', 'shape']) {
        if (object[name] !== undefined) objectInput(name).value = object[name] ?? '';
      }
      for (const name of ['position', 'scale', 'rotation'])
        object[name].forEach((value, index) => { objectInput(name + index).value = value; });
      for (const group of form.querySelectorAll('[data-scene-type],[data-scene-types]')) {
        group.hidden = !(group.dataset.sceneTypes ?? group.dataset.sceneType).split(' ').includes(object.type);
        for (const field of group.querySelectorAll('input,select,button')) field.disabled = group.hidden;
      }
      const assetSelector = objectInput('asset');
      $('scene-asset-label').textContent = object.type === 'shape' ? 'Alphabet' : 'Asset';
      const type = object.type === 'shape' ? 'alphabet' : object.type;
      assetSelector.replaceChildren(...project.assets.filter(asset => asset.type === type)
        .map(asset => new Option(asset.name, asset.id)));
      if (object.type === 'shape') {
        assetSelector.prepend(new Option('No alphabet', ''));
        object.dimensions.forEach((v,i) => objectInput('dimensions'+i).value = v);
      }
      assetSelector.value = object.asset ?? '';
      $('scene-object-asset').hidden = object.type !== 'shape' && !object.asset;
      objectInput('animation').value = object.animation.type;
      objectInput('amplitude').value = object.animation.amplitude;
      objectInput('frequency').value = object.animation.speed;
      objectInput('direction').value = object.animation.direction;
      animationOptions();
      const attached = object.sound;
      $('scene-sound-name').textContent = attached ?
        project.assets.find(asset => asset.id === attached.asset).name : 'No sound attached';
      $('scene-sound-options').hidden = !attached;
      $('scene-sound-attach').textContent = attached ? 'Replace sound…' : 'Attach sound…';
      $('scene-sound-remove').hidden = !attached;
      objectInput('soundVolume').value = attached?.volume ?? 1;
      objectInput('soundVolume').disabled = !attached;
      objectInput('soundLoop').checked = attached?.loop ?? false;
      objectInput('soundLoop').disabled = !attached;
      $('scene-key-time').max = project.duration;
      $('scene-key-list').replaceChildren(...object.keyframes.map(key => {
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = key.time + ' s · ' + key.easing;
        button.onclick = () => selectKey(object, key.time);
        return button;
      }));
      loadKey(object, Math.min(project.duration, time));
    }
    const library = $('scene-alphabets');
    const prior = library.value;
    library.replaceChildren(...project.assets.filter(asset => asset.type === 'alphabet')
      .map(asset => new Option(asset.name, asset.id)));
    if ([...library.options].some(option => option.value === prior)) library.value = prior;
    project.viewer.forEach((value, index) => { $('scene-view-' + index).value = value; });
    setStep(editingStep);
    syncTime();
  }

  function syncTime() {
    $('scene-time').value = time;
    $('scene-time-value').textContent = time.toFixed(2) + ' / ' + project.duration + ' s';
    $('scene-play').textContent = playing ? 'Pause' : 'Play';
    timeline.style.setProperty('--playhead', time / project.duration * 100 + '%');
  }

  function pause() {
    playing = false;
    preview.setEditable(time === 0);
    preview.stopAudio();
    syncTime();
  }

  async function run(action) {
    if (busy) return;
    busy = true;
    pause();
    panel.inert = true;
    controls.inert = true;
    preview.setActive(false);
    report('');
    try { await action(); }
    catch (error) { reportError(error); }
    finally {
      busy = false;
      panel.inert = false;
      controls.inert = false;
      preview.setActive(active && !playing);
    }
  }

  async function buildEntries(next, nextFiles) {
    const entries = [];
    try {
      for (const object of next.objects) entries.push(await preview.build(object, nextFiles.get(object.asset), nextFiles.get(object.sound?.asset)));
      return entries;
    } catch (error) {
      entries.forEach(preview.disposal);
      throw error;
    }
  }

  async function replace(next, nextFiles, persist = true) {
    next = validateScene(next);
    checkAssets(next, nextFiles);
    const entries = await buildEntries(next, nextFiles);
    for (const asset of next.assets) {
      if (asset.type !== 'alphabet') continue;
      try { await preview.getAlphabet(nextFiles.get(asset.id)); }
      catch (error) { entries.forEach(preview.disposal); throw error; }
    }
    preview.replace(entries);
    selected = undefined;
    setStep(1);
    preview.select(undefined);
    time = 0;
    preview.setEditable(true);
    if (viewMode.isPassenger()) preview.setPassenger(true, next.viewer);
    if (persist) commit(next, nextFiles);
    else { project = next; files = nextFiles; sync(); }
  }

  async function addObjects(objects, assets = project.assets, nextFiles = files) {
    const next = validateScene({...project, assets, objects:[...project.objects, ...objects]});
    checkAssets(next, nextFiles);
    const entries = await buildEntries({...next, objects:next.objects.slice(project.objects.length)}, nextFiles);
    entries.forEach(entry => preview.insert(entry));
    selected = objects.at(-1)?.id ?? selected;
    setStep(1);
    preview.select(selected);
    commit(next, nextFiles);
  }

  async function changeObject(id, patch, nextFiles = files, assets = project.assets) {
    const prior = project.objects.find(item => item.id === id);
    if (!prior) return;
    const changed = {...project, assets, objects:project.objects.map(item => item.id === id ? {...item, ...patch} : item)};
    const cleaned = discardUnusedAssets(changed, nextFiles, [prior.sound?.asset]);
    const next = validateScene(cleaned.scene);
    checkAssets(next, cleaned.files);
    const updated = next.objects.find(item => item.id === id);
    if (prior.asset !== updated.asset || prior.text !== updated.text || prior.shape !== updated.shape ||
        String(prior.dimensions) !== String(updated.dimensions) || prior.sound?.asset !== updated.sound?.asset) {
      preview.insert(await preview.build(updated, cleaned.files.get(updated.asset), cleaned.files.get(updated.sound?.asset)));
    } else {
      preview.update(updated);
    }
    commit(next, cleaned.files);
  }

  async function attachSound(file) {
    const object = currentObject();
    if (!object || object.type === 'audio') return;
    const asset = {id:crypto.randomUUID(), name:file.name.slice(0,180), type:'audio'};
    const patch = {...readObjectPatch(object),
      sound:{asset:asset.id, volume:1, loop:false}};
    await changeObject(object.id, patch, new Map(files).set(asset.id,file), [...project.assets, asset]);
    report('Sound attached to ' + object.name + '.');
  }

  async function importAsset(type, file, name = file.name) {
    const asset = {id:crypto.randomUUID(), name:name.slice(0, 180), type};
    const assets = [...project.assets, asset];
    const nextFiles = new Map(files).set(asset.id, file);
    checkAssets({...project, assets}, nextFiles);
    if (type === 'alphabet') {
      const next = validateScene({...project, assets});
      await preview.getAlphabet(file);
      const editingText = currentObject()?.type === 'shape' && editingStep === 3;
      const draftText = editingText ? objectInput('text').value : '';
      commit(next, nextFiles);
      $('scene-alphabets').value = asset.id;
      if (editingText) {
        objectInput('asset').value = asset.id;
        objectInput('text').value = draftText;
      }
    } else {
      const fields = {asset:asset.id, name:asset.name.slice(0, 100)};
      if (type === 'audio') fields.volume = 1;
      await addObjects([newObject(type, fields)], assets, nextFiles);
    }
    report(asset.name + ' added.');
  }

  const bindUpload = (id, operation) => {
    $(id).onchange = event => {
      const file = event.target.files[0];
      event.target.value = '';
      if (file) void run(() => operation(file));
    };
  };
  bindUpload('scene-import', async file => {
    report('Opening scene…');
    const next = await openScene(file);
    await replace(next.scene, next.files);
    report('Scene opened.');
  });
  bindUpload('scene-alphabet-import', file => importAsset('alphabet', file));
  bindUpload('scene-sound-import', attachSound);
  $('scene-sound-remove').onclick = () => run(async () => {
    const object = currentObject();
    if (object?.sound) await changeObject(object.id, {...readObjectPatch(object), sound:undefined});
  });
  bindUpload('scene-model-import', file => importAsset('model', file));
  bindUpload('scene-audio-import', file => importAsset('audio', file));
  $('scene-current-alphabet').onclick = () => run(async () => {
    const {name, file} = await alphabetArchive((done, total) => report('Preparing alphabet ' + done + '/' + total + '…'));
    await importAsset('alphabet', file, name);
  });
  $('scene-new').onclick = () => {
    if (project.objects.length || project.assets.length || project.title !== 'Untitled scene') {
      if (!confirm('Replace the current draft with a new scene? Export it first to keep a copy.')) return;
    }
    void run(() => replace(newScene(), new Map()));
  };
  $('scene-export').onclick = () => run(async () => {
    report('Packing scene…');
    await exportScene(project, files);
    report('Scene exported.');
  });
  $('scene-add-object').onclick = () => run(() => addObjects([newObject('shape', {...($('scene-alphabets').value ? {asset:$('scene-alphabets').value} : {})})]));
  $('scene-delete').onclick = () => run(async () => {
    const id = selected;
    const current = project.objects.find(object => object.id === id);
    const objects = project.objects.filter(object => object.id !== id);
    const cleaned = discardUnusedAssets({...project, objects}, files,
      [current.type !== 'shape' ? current.asset : undefined, current.sound?.asset]);
    preview.remove(id);
    selected = undefined;
    preview.select(undefined);
    commit(cleaned.scene, cleaned.files);
  });
  $('scene-remove-alphabet').onclick = () => run(async () => {
    const id = $('scene-alphabets').value;
    if (!id) return;
    if (project.objects.some(object => object.asset === id)) throw Error('Remove or reassign text using this alphabet first.');
    const nextFiles = new Map(files);
    nextFiles.delete(id);
    commit({...project, assets:project.assets.filter(asset => asset.id !== id)}, nextFiles);
  });

  function readObjectPatch(object) {
    const patch = {name:objectInput('name').value.trim(), start:objectInput('start').valueAsNumber,
      end:objectInput('end').value ? objectInput('end').valueAsNumber : null};
    for (const name of ['position', 'scale', 'rotation'])
      patch[name] = degrees.map((_, index) => objectInput(name + index).valueAsNumber);
    if (object.type === 'shape') {
      patch.color = objectInput('color').value;
      patch.shape = objectInput('shape').value;
      patch.dimensions = degrees.map((_, i) => objectInput('dimensions'+i).valueAsNumber);
      patch.asset = objectInput('asset').value || undefined;
    }
    if (object.asset && object.type !== 'shape') patch.asset = objectInput('asset').value;
    if (object.type === 'shape') {
      patch.text = objectInput('text').value.normalize('NFC');
      patch.enter = objectInput('enter').valueAsNumber;
    }
    if (object.type === 'audio') patch.volume = objectInput('volume').valueAsNumber;
    if (object.sound) patch.sound = {...object.sound, volume:objectInput('soundVolume').valueAsNumber,
      loop:objectInput('soundLoop').checked};
    patch.animation = {type:objectInput('animation').value, amplitude:objectInput('amplitude').valueAsNumber,
      speed:objectInput('frequency').valueAsNumber, direction:objectInput('direction').value};
    return patch;
  }

  form.onsubmit = event => {
    event.preventDefault();
    const id = selected;
    const object = currentObject();
    if (!object || !validateObjectForm()) return;
    const nextStep = editingStep < 5 ? editingStep + 1 : 5;
    const patch = readObjectPatch(object);
    void run(async () => {
      await changeObject(id, patch);
      setStep(nextStep);
      report('Object saved.');
    });
  };

  const currentObject = () => project.objects.find(item => item.id === selected);
  $('scene-key-playhead').onclick = () => {
    if (currentObject()) loadKey(currentObject(), Math.min(project.duration, Math.round(time * 100) / 100));
  };
  $('scene-key-time').onchange = () => {
    if (currentObject() && $('scene-key-time').checkValidity()) loadKey(currentObject(), $('scene-key-time').valueAsNumber);
  };
  $('scene-key-save').onclick = () => {
    const object = currentObject();
    if (!object || !validateObjectForm()) return;
    const seconds = $('scene-key-time').valueAsNumber;
    const key = {time:seconds, easing:$('scene-key-easing').value,
      position:degrees.map((_, i) => $('keyPosition'+i).valueAsNumber),
      rotation:degrees.map((_, i) => $('keyRotation'+i).valueAsNumber)};
    const patch = {...readObjectPatch(object), keyframes:[...object.keyframes.filter(k => k.time !== seconds), key],
      ...(seconds === 0 ? {position:key.position, rotation:key.rotation} : {})};
    void run(async () => {
      await changeObject(object.id, patch);
      time = seconds;
      syncTime();
      loadKey(currentObject(), seconds);
      preview.setEditable(time === 0);
      report('Keyframe saved.');
    });
  };
  $('scene-key-remove').onclick = () => run(async () => {
    const object = currentObject();
    if (object) await changeObject(object.id, {keyframes:object.keyframes.filter(k => k.time !== $('scene-key-time').valueAsNumber)});
  });

  $('scene-settings').onsubmit = event => {
    event.preventDefault();
    void run(async () => {
      const next = validateScene({...project, title:$('scene-title').value.trim(), duration:$('scene-duration').valueAsNumber,
        viewer:degrees.map((_, index) => $('scene-view-' + index).valueAsNumber)});
      time = Math.min(time, next.duration);
      if (viewMode.isPassenger()) preview.setPassenger(true, next.viewer);
      commit(next);
    });
  };

  $('scene-transform').onchange = event => preview.setMode(event.target.value);
  passenger.onchange = () => viewMode.setManual(passenger.checked);
  $('scene-play').onclick = async () => {
    if (playing) { pause(); preview.setActive(active); return; }
    if (!active || busy) return;
    if (time >= project.duration) time = 0;
    try {
      await preview.resumeAudio();
      if (!active || busy || playing) return;
      playing = true;
      preview.setActive(true);
      preview.setEditable(false);
      syncTime();
    } catch (error) { reportError(error); }
  };
  $('scene-time').oninput = event => {
    preview.stopAudio();
    time = event.target.valueAsNumber;
    preview.setEditable(!playing && time === 0);
    syncTime();
    if (!playing && currentObject()) loadKey(currentObject(), Math.min(project.duration, Math.round(time * 100) / 100));
  };

  $('scene-ask').onclick = async () => {
    const object = project.objects.find(item => item.id === selected);
    const direction = $('scene-instruction').value.trim();
    if (!object || !direction || busy) return;
    const state = project;
    const button = $('scene-ask');
    button.disabled = true;
    report('Preparing an edit…');
    try {
      const patch = await ai.suggestSceneEdit(object, direction, state.duration);
      if (!patch || project !== state || selected !== object.id) { report(''); return; }
      const allowed = ['name', 'position', 'rotation', 'scale', 'start', 'end',
        ...({shape:['color','text','enter','shape','dimensions'], audio:['volume'], model:[]}[object.type])];
      const entries = Object.entries(patch);
      if (!entries.length || entries.some(([name]) => !allowed.includes(name))) throw Error('The proposed edit uses unsupported fields.');
      validateScene({...state, objects:state.objects.map(item => item.id === object.id ? {...item, ...patch} : item)});
      suggestion = {id:object.id, patch};
      $('scene-proposal-value').textContent = JSON.stringify(patch, null, 2);
      $('scene-proposal').hidden = false;
      report('Review the proposed edit.');
    } catch (error) { reportError(error); }
    finally { button.disabled = false; }
  };
  $('scene-apply-proposal').onclick = () => {
    if (suggestion) void run(() => changeObject(suggestion.id, suggestion.patch));
  };
  $('scene-discard-proposal').onclick = () => {
    suggestion = undefined;
    $('scene-proposal').hidden = true;
    report('');
  };

  sync();
  return {
    scene:preview.scene, camera:preview.camera,
    setFullscreen(value) { viewMode.setFullscreen(value); },
    setActive(value) {
      active = value;
      preview.setActive(value && !busy);
      if (!value) { pause(); return; }
      if (!restored) {
        restored = true;
        void run(async () => {
          const draft = await restore();
          if (draft) await replace(draft.project, draft.files, false);
        });
      }
    },
    frame(delta) {
      if (playing) {
        const next = advanceSceneLoop(time, delta, project.duration);
        if (next.wrapped) preview.stopAudio();
        time = next.time;
        syncTime();
      }
      preview.frame(time, playing, playing || viewMode.isPassenger() || time > 0, true);
    }
  };
}
