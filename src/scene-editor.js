import {morphKind} from './scene-morph.js?v=morph2';
import {setupProjects} from './projects.js?v=morph2';
import {sceneContext, proposeScene} from './scene-plan.js?v=morph2';
import {loadCatalog, loadSource} from './shader-catalog.js?v=fresh1';
import {convertShader} from './import-shader.js';
import {restoreTemporalSettings} from './temporal.js?v=speed1';
import {defaultEffect} from './scene-effects.js';
import {DEFAULT_SETTINGS} from './format.js?v=edges1';
import {download, readFontFile, readMaterialFile} from './package.js?v=import-formats1';
import {createScenePreview} from './scene-preview.js?v=morph2';
import {checkAssets, exportScene, openScene, newObject, newScene, validateScene, validateSceneShader, shapeDimensions, pruneUnusedAssets} from './scene-project.js?v=morph2';

import {sampleMotion, advanceSceneLoop} from './scene-motion.js?v=motion-scale1';

const $ = id => document.getElementById(id);
const degrees = ['X', 'Y', 'Z'];
const EFFECT_STEP = 6;
const MOTION_STEP = 2;

// Slider levels 1–10 map to the existing audio gain range (5 is unity).
export const volumeLevel = gain => Math.max(1, Math.min(10, Math.round(gain * 5)));
export const volumeGain = level => level / 5;

// Fullscreen forces passenger mode without changing the user's checkbox choice.
export function createSceneViewMode(apply, initiallyPassenger = false, onFullscreenChange = ()=>{}) {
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
    isFullscreen:()=>fullscreen,
    setManual(value) { change(() => {manual = value;}); },
    setFullscreen(value) {
      if (value === fullscreen) return;
      change(() => {fullscreen = value;});
      onFullscreenChange(value);
    }
  };
}

// Android numeric keyboards may omit '-' even for negative ranges. Use a
// regular keyboard for signed coordinates and parse them only on completed edits.
export function signedNumber(value, limit) {
  const normalized = String(value).trim().replace(/^−/, '-').replace(',', '.');
  if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(normalized)) return NaN;
  const number = Number(normalized);
  return Number.isFinite(number) && Math.abs(number) <= limit ? number : NaN;
}

function signedInput(input, limit) {
  input.type = 'text';
  input.inputMode = 'text';
  input.autocomplete = 'off';
  input.autocapitalize = 'off';
  input.spellcheck = false;
  input.dataset.signedLimit = String(limit);
}

function readNumber(input) {
  return input.dataset.signedLimit === undefined ? input.valueAsNumber : signedNumber(input.value, Number(input.dataset.signedLimit));
}

export function keyframePatch(object, key) {
  return {keyframes:[...object.keyframes.filter(frame => frame.time !== key.time), key],
    ...(key.time === 0 ? {position:key.position, rotation:key.rotation, scale:key.scale ?? object.scale} : {})};
}

export function initSceneEditor({canvas, checkShader, makeMaterial, ai, restore, save}) {
  let project = newScene(), files = new Map(), selected, time = 0, playing = false;
  let active = false, busy = false, restored = false, suggestion, saveQueue = Promise.resolve();
  let editingStep = 1, collaboration, readOnly = false;
  const panel = $('scene-editor');
  const controls = $('scene-controls');
  const inspector = $('scene-object');
  const form = $('scene-object-form');
  const timeline = $('scene-tracks');
  const passenger = $('scene-passenger');

  const preview = createScenePreview({canvas, checkShader, makeMaterial,
    onPose(id,transform) { if (!busy && !readOnly && !playing) collaboration?.pose(id,transform); },
    onSelect:select, onTransform(id, patch) {
      if (busy || readOnly || playing || !id) return;
      changeObject(id, patch).catch(reportError);
    }
  });

  const viewMode = createSceneViewMode(value => preview.setPassenger(value, project.viewer), passenger.checked,
    value => value ? startPlayback(true) : stopPlayback());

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

  function commit(next, nextFiles = files, keyTime = time) {
    const used = pruneUnusedAssets(next, nextFiles, true);
    discardScenePlan();
    project = used.scene;
    files = used.files;
    suggestion = undefined;
    $('scene-proposal').hidden = true;
    if (collaboration) collaboration.change();
    else saveDraft();
    sync(keyTime);
  }

  function showSection(section) {
    for (const button of panel.querySelectorAll('[data-section]')) {
      if (button.dataset.section === section) button.setAttribute('aria-current','step');
      else button.removeAttribute('aria-current');
    }
    for (const pane of panel.querySelectorAll('[data-section-panel]')) pane.hidden = pane.dataset.sectionPanel !== section;
  }
  for (const button of panel.querySelectorAll('[data-section]')) button.onclick = () => {
    document.activeElement?.blur();
    showSection(button.dataset.section);
  };

  function select(id, step = id === selected ? editingStep : 1) {
    if (busy || playing) return;
    selected = id;
    if (id) showSection('objects');
    setStep(step);
    suggestion = undefined;
    $('scene-proposal').hidden = true;
    preview.select(id);
    sync();
  }

  function objectInput(name) { return form.elements.namedItem(name); }

  function wireVolume(slider, output) {
    const update = () => { output.value = slider.value; };
    slider.addEventListener('input', update);
    return gain => { slider.value = volumeLevel(gain); update(); };
  }
  const syncObjectVolume = wireVolume(objectInput('soundVolume'), $('scene-sound-volume-value'));
  const syncGlobalVolume = wireVolume($('scene-global-sound-volume'), $('scene-global-volume-value'));

  function setStep(step) {
    editingStep = Math.max(1, Math.min(inspector.querySelectorAll('[data-scene-step]').length, step));
    for (const button of inspector.querySelectorAll('[data-scene-step]')) {
      const active = Number(button.dataset.sceneStep) === editingStep;
      if (active) button.setAttribute('aria-current', 'step');
      else button.removeAttribute('aria-current');
    }
    for (const section of inspector.querySelectorAll('[data-scene-panel]'))
      section.hidden = Number(section.dataset.scenePanel) !== editingStep;
  }
  for (const button of inspector.querySelectorAll('[data-scene-step]'))
    button.onclick = () => {
      // Commit the focused field before hiding its tab, including on touch
      // browsers that do not move focus to buttons when tapped.
      const focused = document.activeElement;
      if (form.contains(focused) || $('scene-motion-panel').contains(focused)) focused.blur();
      setStep(Number(button.dataset.sceneStep));
    };
  $('scene-objects').onchange = event => {
    if (busy || playing) event.target.value = selected ?? '';
    else select(event.target.value || undefined, 1);
  };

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
      const signed = /position|rotation|offset/i.test(field);
      if (signed) {
        const limit = /rotation/i.test(field) ? 360000 : 1000;
        signedInput(input, limit);
      } else {
        input.min = '.001';
        input.max = '1000';
      }
      input.name = field + index;
      if (field.startsWith('key')) input.id = field + index;
      row.append(input);
      group.append(row);
    });
    parent.append(group);
  }
  addVector($('scene-base-position'), 'position', 'Position (m)');
  degrees.forEach((_, i) => signedInput(objectInput('rotation' + i), 360000));
  addVector($('scene-base-scale'), 'scale', 'Scale');
  addVector($('scene-dimensions'), 'dimensions', 'Dimensions (m)');
  addVector($('scene-key-transform'), 'keyScale', 'Scale');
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
  addVector($('scene-effect-offset'),'effectOffset','Local offset (m)');
  function loadKey(object, seconds) {
    const frame = object.keyframes.find(key => key.time === seconds);
    const pose = sampleMotion(object, seconds);
    $('scene-key-time').value = seconds;
    $('scene-key-easing').value = frame?.easing ?? 'linear';
    for (const [field, key] of [['scale','keyScale'],['position','keyPosition'],['rotation','keyRotation']])
      pose[field].forEach((v,i) => $(key+i).value = v);
  }
  function selectKey(object, seconds) {
    if (playing || busy) return;
    select(object.id, MOTION_STEP);
    time = seconds;
    preview.setEditable(!readOnly && time === 0);
    syncTime();
    loadKey(object, seconds);
  }

  function rowButton(object, className) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = className;
    button.textContent = object.name;
    button.setAttribute('aria-pressed', String(object.id === selected));
    button.onclick = () => select(object.id, className === 'scene-clip' ? MOTION_STEP : 1);
    return button;
  }

  function syncMorph(object) {
    const incoming = project.objects.find(o => o.morph?.target === object.id);
    const used = new Set(project.objects.filter(o => o !== object && o.morph).flatMap(o => [o.id,o.morph.target]));
    const types = new Map(project.assets.map(a => [a.id,a.type]));
    const kind = morphKind(object,types);
    const isText = kind === 'text';
    $('morph-title').textContent = isText ? 'Text morph' : 'Shape morph';
    const targets = project.objects.filter(o => o !== object && kind && morphKind(o,types) === kind && !used.has(o.id));
    const {morph} = object;
    $('morph-remove').hidden = !morph && !incoming;
    $('morph-fields').hidden = Boolean(incoming) || !targets.length;
    $('morph-hint').textContent = incoming ? 'Morph target of ' + incoming.name + '. Edit timing on the starting object.' :
      !kind ? 'Use two shapes or two texts with imported fonts, without particle effects.' :
      isText && !targets.length ? 'Add a second text with an imported font and no particle effects or other morph.' :
      isText ? 'Letters follow each font and text size. During the transition, filled outlines use the face colors and fitted depth. Return to 0 s to edit both texts.' :
      !targets.length ? 'Add another solid shape without text or effects to create a morph.' :
      'Playback shows one solid shape, even for guides. Return to 0 s to edit both shapes.';
    if ($('morph-fields').hidden) return;
    const select = $('morph-target');
    select.replaceChildren(...targets.map(o => {
      const label = isText ? '“' + o.text + '” · ' + project.assets.find(a=>a.id===o.asset).name : o.name + ' · ' + o.shape;
      return new Option(label + ' #' + (project.objects.indexOf(o)+1),o.id);
    }));
    select.value = morph?.target ?? targets[0].id;
    const defaults = () => {
      const target = targets.find(o => o.id === select.value);
      const limit = target.end ?? project.duration;
      const start = time >= object.start && time < limit && time <= (object.end ?? limit) ? time : object.start;
      $('morph-start').value = start;
      $('morph-end').value = Math.min(limit,Math.max(target.start,start+2));
    };
    select.onchange = defaults;
    if (morph) {
      $('morph-start').value = morph.start;
      $('morph-end').value = morph.end;
    } else defaults();
    $('morph-easing').value = morph?.easing ?? 'ease';
    $('morph-save').textContent = morph ? 'Update morph' : 'Create morph';
  }

  $('morph-save').onclick = () => run(async () => {
    const morph = {target:$('morph-target').value,start:$('morph-start').valueAsNumber,
      end:$('morph-end').valueAsNumber,easing:$('morph-easing').value};
    const midpoint = (morph.start + morph.end)/2;
    await changeObject(selected,{morph},files,project.assets,midpoint);
    time = midpoint;
    pause();
    report('Morph saved. Showing the midpoint.');
  });
  $('morph-remove').onclick = () => run(async () => {
    const source = project.objects.find(o => o.morph?.target === selected) ?? currentObject();
    await changeObject(source.id,{morph:undefined});
    report('Morph removed.');
  });

  function sync(keyTime = time) {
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
      'Add an object to choose its shape, text, animation, sound and movement.';
    timeline.replaceChildren(...project.objects.map(object => {
      const row = document.createElement('div');
      row.className = 'scene-track';
      const button = rowButton(object, 'scene-clip');
      const length = (object.end ?? project.duration) - object.start;
      button.dataset.type = object.type;
      button.style.left = (object.start / project.duration * 100) + '%';
      button.style.width = (length / project.duration * 100) + '%';
      button.title = object.name + ' · ' + object.start + ' s';
      row.append(button);
      if (object.morph) {
        const {target,start,end} = object.morph;
        const band = document.createElement('span');
        band.className = 'scene-morph-band';
        band.style.left = start/project.duration*100 + '%';
        band.style.width = (end-start)/project.duration*100 + '%';
        button.title += ' → ' + project.objects.find(o => o.id === target).name + ' · ' + start + '–' + end + ' s';
        row.append(band);
      }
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
    $('scene-file-list').replaceChildren(...project.assets.filter(asset => asset.type !== 'audio').map(asset => {
      const row = document.createElement('li');
      row.textContent = asset.name + ' · ' + (asset.type === 'model' ? 'GLB' : asset.type);
      return row;
    }));
    inspector.hidden = !object;
    if (object) {
      for (const name of ['name', 'text', 'color', 'start', 'end', 'enter', 'shape']) {
        if (object[name] !== undefined) objectInput(name).value = object[name] ?? '';
      }
      for (const name of ['position', 'scale', 'rotation'])
        object[name].forEach((value, index) => { objectInput(name + index).value = value; });
      for (const group of form.querySelectorAll('[data-scene-type],[data-scene-types]')) {
        group.hidden = !(group.dataset.sceneTypes ?? group.dataset.sceneType).split(' ').includes(object.type);
        for (const field of group.querySelectorAll('input,select,button')) field.disabled = group.hidden;
      }
      objectInput('solid').checked = !!object.solid;
      const assetSelector = objectInput('asset');
      $('scene-asset-label').textContent = object.type === 'shape' ? 'Font' : 'Asset';
      const type = object.type === 'shape' ? 'alphabet' : object.type;
      assetSelector.replaceChildren(...project.assets.filter(asset => asset.type === type || (type === 'alphabet' && asset.type === 'font'))
        .map(asset => new Option(asset.name, asset.id)));
      if (object.type === 'shape') {
        assetSelector.prepend(new Option('Choose a font', ''));
        object.dimensions.forEach((v,i) => objectInput('dimensions'+i).value = v);
      }
      assetSelector.value = object.asset ?? '';
      const sources = preview.shaderSources(object.id);
      const shaderList = $('scene-shader-select');
      const index = shaderList.dataset.object === object.id ? shaderList.selectedIndex : 0;
      shaderList.replaceChildren(...sources.map((_,i) => new Option('Shader '+(i+1),String(i))));
      shaderList.dataset.object = object.id;
      shaderList.selectedIndex = Math.max(0,Math.min(index,sources.length-1));
      $('scene-imported-shaders').hidden = !sources.length;
      $('scene-shader-source').value = object.shaderEdits?.[shaderList.value] ?? sources[shaderList.selectedIndex] ?? '';
      inspector.querySelector('[data-scene-step="3"]').hidden=object.type==='effect';
      const effectType = objectInput('effectType');
      effectType.options[0].disabled = object.type === 'effect';
      effectType.value = object.effect?.type ?? '';
      $('scene-effect-properties').hidden=!object.effect;
      if (object.effect) {
        for (const key of ['Color','Size','Density','Speed']) objectInput('effect'+key).value=object.effect[key.toLowerCase()];
        object.effectOffset.forEach((v,i)=>objectInput('effectOffset'+i).value=v);
      }
      const shaderPicker = $('scene-text-shader');
      shaderPicker.replaceChildren(new Option('None', ''));
      if (object.shader && !object.shaderAsset) shaderPicker.add(new Option('Current material', 'current'));
      for (const asset of project.assets.filter(asset => asset.type === 'shader'))
        shaderPicker.add(new Option(asset.name, asset.id));
      shaderPicker.value = object.shaderAsset ?? (object.shader ? 'current' : '');
      const hasFont = project.assets.some(asset => asset.id === object.asset && asset.type === 'font');
      $('scene-geometry').hidden = !hasFont;
      if (hasFont) {
        const geometry = {...DEFAULT_SETTINGS,previewEdges:false,previewEdgeColor:'#9ce7e1',...object.geometry};
        for (const input of form.querySelectorAll('[data-geometry]')) {
          if (input.type === 'checkbox') input.checked = geometry[input.name];
          else input.value = geometry[input.name];
          const label = input.closest('label');
          const modes = {bevel:['Bevel'],radius:['Outline','Inflated'],twist:['Twist']};
          label.hidden = label.dataset.modes ? label.dataset.modes !== geometry.extrusion :
            modes[input.name] ? !modes[input.name].includes(geometry.extrusion) :
            ['depth','segments'].includes(input.name) && geometry.extrusion === 'Flat';
        }
        objectInput('previewEdgeColor').disabled = !geometry.previewEdges;
      }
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
      syncObjectVolume(attached?.volume ?? 1);
      objectInput('soundVolume').disabled = !attached;
      objectInput('soundLoop').checked = attached?.loop ?? true;
      objectInput('soundLoop').disabled = !attached;
      syncMorph(object);
      $('scene-key-time').max = project.duration;
      $('scene-key-list').replaceChildren(...object.keyframes.map(key => {
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = key.time + ' s · ' + key.easing;
        button.onclick = () => selectKey(object, key.time);
        return button;
      }));
      loadKey(object, Math.min(project.duration, keyTime));
    }
    const global = project.globalSound;
    $('scene-global-sound-name').textContent = global ?
      project.assets.find(asset => asset.id === global.asset).name : 'No global sound';
    $('scene-global-sound-attach').textContent = global ? 'Replace global sound…' : 'Attach global sound…';
    $('scene-global-sound-options').hidden = !global;
    $('scene-global-sound-remove').hidden = !global;
    syncGlobalVolume(global?.volume ?? 1);
    $('scene-global-sound-volume').disabled = !global;
    $('scene-global-sound-loop').checked = global?.loop ?? true;
    $('scene-global-sound-loop').disabled = !global;
    setStep(editingStep);
    syncTime();
  }

  function syncTime() {
    $('scene-time').value = time;
    $('scene-time-value').textContent = time.toFixed(2) + ' / ' + project.duration + ' s';
    $('scene-play').textContent = playing ? 'Pause' : 'Play';
    timeline.style.setProperty('--playhead', time / project.duration * 100 + '%');
  }

  function pause(preserveOneShots = false) {
    playing = false;
    preview.setEditable(!readOnly && time === 0);
    preview.stopAudio(preserveOneShots);
    syncTime();
  }

  function preparePlayback() {
    // Invoke on the user's gesture before requesting native fullscreen.
    void preview.resumeAudio().catch(reportError);
  }

  function startPlayback(restart = false) {
    if (!active || busy) return;
    if (restart || time >= project.duration) {
      time = 0;
      preview.stopAudio();
    }
    playing = true;
    preview.setActive(true);
    preview.setEditable(false);
    syncTime();
    // Visual playback must not wait for the browser to unlock WebAudio.
    preparePlayback();
  }

  function stopPlayback() {
    time = 0;
    pause();
    preview.setActive(active && !busy);
    if (currentObject()) loadKey(currentObject(), 0);
  }

  function setReadOnly(value) {
    if (value !== readOnly) preview.setEditable(!value && !playing && time === 0);
    if (!value) preview.previewPose(null);
    readOnly=value;
    panel.classList.toggle('viewing', value);
    for (const section of ['scene-settings','scene-object','scene-add-object']) $(section).inert=value;
    panel.querySelector('[data-section-panel="files"]').inert=value;
    $('scene-transform').disabled=value;
  }

  async function run(action, allowStepNavigation = false) {
    if (busy) return;
    busy = true;
    pause();
    // On a field blur, keep the step tabs clickable while
    // the preview rebuilds. Freeze editable fields to prevent lost edits.
    const locked = allowStepNavigation ? [...form.querySelectorAll('[data-scene-panel]'),$('scene-motion-panel'),$('scene-settings'),$('scene-objects')] : [panel];
    locked.forEach(element => { element.inert = true; });
    controls.inert = passenger.disabled = true;
    preview.setActive(false);
    report('');
    try { await action(); }
    catch (error) { reportError(error); }
    finally {
      busy = false;
      locked.forEach(element => { element.inert = false; });
      controls.inert = passenger.disabled = false;
      setReadOnly(readOnly);
      if (viewMode.isFullscreen() && active) startPlayback(true);
      else preview.setActive(active && !playing);
    }
  }

  async function buildEntries(next, nextFiles) {
    const entries = [];
    try {
      for (const object of next.objects) entries.push(await preview.build(object, nextFiles.get(object.asset), nextFiles.get(object.sound?.asset), next.assets.find(a => a.id === object.asset)?.type));
      return entries;
    } catch (error) {
      entries.forEach(preview.disposal);
      throw error;
    }
  }

  async function replace(next, nextFiles, persist = true, preserveView = false) {
    const used = pruneUnusedAssets(validateScene(next), nextFiles, true);
    next = used.scene;
    nextFiles = used.files;
    checkAssets(next, nextFiles);
    const entries = await buildEntries(next, nextFiles);
    for (const asset of next.assets) {
      if (asset.type !== 'alphabet') continue;
      try { await preview.getAlphabet(nextFiles.get(asset.id)); }
      catch (error) { entries.forEach(preview.disposal); throw error; }
    }
    let global;
    try { global = await preview.buildGlobalSound(next.globalSound, nextFiles.get(next.globalSound?.asset)); }
    catch (error) { entries.forEach(preview.disposal); throw error; }
    discardScenePlan();
    preview.replace(entries);
    preview.setGlobalSound(global);
    selected = undefined;
    setStep(1);
    preview.select(undefined);
    time = 0;
    preview.setEditable(!readOnly);
    if (!preserveView && viewMode.isPassenger()) preview.setPassenger(true, next.viewer);
    if (persist) commit(next, nextFiles);
    else { project = next; files = nextFiles; sync(); }
  }

  async function addObjects(objects, assets = project.assets, nextFiles = files) {
    const next = validateScene({...project, assets, objects:[...project.objects, ...objects]});
    checkAssets(next, nextFiles);
    const entries = await buildEntries({...next, objects:next.objects.slice(project.objects.length)}, nextFiles);
    insertObjects(next, nextFiles, entries);
  }

  function insertObjects(next, nextFiles, entries) {
    entries.forEach(entry => preview.insert(entry));
    selected = entries.at(-1)?.object.id ?? selected;
    setStep(1);
    preview.select(selected);
    commit(next, nextFiles);
  }

  async function changeObject(id, patch, nextFiles = files, assets = project.assets, keyTime = time) {
    const prior = project.objects.find(item => item.id === id);
    if (!prior) return;
    const changed = {...project, assets, objects:project.objects.map(item => item.id === id ? {...item, ...patch} : item)};
    const cleaned = pruneUnusedAssets(changed, nextFiles, true);
    const next = validateScene(cleaned.scene);
    checkAssets(next, cleaned.files);
    const updated = next.objects.find(item => item.id === id);
    if ('solid' in patch || 'effect' in patch || patch.effectOffset || patch.shaderEdits || patch.geometry || 'shader' in patch || prior.asset !== updated.asset || prior.text !== updated.text || prior.shape !== updated.shape ||
        String(prior.dimensions) !== String(updated.dimensions) || prior.sound?.asset !== updated.sound?.asset) {
      preview.insert(await preview.build(updated, cleaned.files.get(updated.asset), cleaned.files.get(updated.sound?.asset), next.assets.find(a => a.id === updated.asset)?.type));
    } else {
      preview.update(updated);
    }
    commit(next, cleaned.files, keyTime);
  }

  async function attachSound(file) {
    const object = currentObject();
    if (!object) return;
    const asset = {id:crypto.randomUUID(), name:file.name.slice(0,180), type:'audio'};
    const patch = {sound:{asset:asset.id, volume:1, loop:true}};
    await changeObject(object.id, patch, new Map(files).set(asset.id,file), [...project.assets, asset]);
    report('Sound attached to ' + object.name + '.');
  }

  const bindUpload = (id, operation) => {
    $(id).onchange = event => {
      const file = event.target.files[0];
      event.target.value = '';
      if (file) void run(() => operation(file));
    };
  };
  async function addShader(name, source, settings) {
    const converted = convertShader(source);
    checkShader(converted.code);
    const shader = validateSceneShader({...DEFAULT_SETTINGS, ...settings,
      ...restoreTemporalSettings({speed:1, ...settings}), source:converted.code});
    const asset = {id:crypto.randomUUID(), type:'shader', name:name.slice(0,180)};
    await applySceneSettings({}, new Map(files).set(asset.id, new Blob([JSON.stringify(shader)])), [...project.assets, asset]);
    await saveQueue;
    report(asset.name + ' imported.');
  }
  bindUpload('scene-import-shader', async file => {
    const {source, settings} = await readMaterialFile(file);
    await addShader(file.name, source, settings);
  });
  const picker = $('shader-picker'), galleryFrame = picker.querySelector('iframe');
  $('browse-shaders').onclick = () => {
    galleryFrame.src = './gallery/?pick=1';
    picker.showModal();
  };
  picker.addEventListener('close', () => { galleryFrame.src = 'about:blank'; });
  window.addEventListener('message', event => {
    if (!picker.open || event.origin !== location.origin || event.source !== galleryFrame.contentWindow ||
        event.data?.type !== 'shaderlab:pick' || typeof event.data.id !== 'string') return;
    const id = event.data.id;
    picker.close();
    void run(async () => {
      const catalog = await loadCatalog();
      const entry = catalog.shaders.find(shader => shader.id === id);
      if (!entry) throw Error('Shader no longer in the gallery.');
      await addShader(entry.name, await loadSource(entry), {...catalog.settings, ...entry.settings});
    });
  });
  bindUpload('scene-font-file', async file => {
    const {bytes,name} = await readFontFile(file);
    const blob = new Blob([bytes]);
    await preview.getFont(blob);
    const asset = {id:crypto.randomUUID(), type:'font', name:name.slice(0,180)};
    await applySceneSettings({}, new Map(files).set(asset.id,blob), [...project.assets,asset]);
    await saveQueue;
    report(asset.name + ' imported.');
  });
  bindUpload('scene-sound-import', attachSound);
  $('scene-sound-remove').onclick = () => run(async () => {
    const object = currentObject();
    if (object?.sound) await changeObject(object.id, {sound:undefined});
  });
  bindUpload('scene-model-import', async file => {
    const name = file.name.replace(/\.glb$/i, '').trim().slice(0,100) || 'Model';
    const asset = {id:crypto.randomUUID(), type:'model', name:file.name.trim().slice(0,180) || name};
    const assets = [...project.assets, asset], nextFiles = new Map(files).set(asset.id,file);
    const object = newObject('model',{asset:asset.id, name, position:[0,0,0]});
    const emptyDraft = !project.objects.length && !project.globalSound && project.title === 'Untitled scene';
    const next = validateScene({...project, assets, objects:[...project.objects, object],
      title:emptyDraft ? name : project.title});
    checkAssets(next, nextFiles);
    const entry = await preview.build(next.objects.at(-1), file);
    if (entry.modelClip?.duration > 0) {
      next.duration = Math.min(600, Math.max(emptyDraft ? .1 : project.duration, entry.modelClip.duration));
    }
    insertObjects(next, nextFiles, [entry]);
    showSection('objects');
    await saveQueue;
    report(asset.name + ' added to the scene.');
  });
  async function attachGlobal(file) {
    const asset = {id:crypto.randomUUID(), name:file.name.slice(0,180), type:'audio'};
    const settings = readSceneSettings();
    const globalSound = {...(settings.globalSound ?? {volume:1,loop:true}), asset:asset.id};
    await applySceneSettings({...settings,globalSound}, new Map(files).set(asset.id,file), [...project.assets,asset]);
    report('Global sound attached.');
  }
  bindUpload('scene-global-sound-import', attachGlobal);
  $('scene-global-sound-remove').onclick = () => run(async () => {
    await applySceneSettings({...readSceneSettings(),globalSound:undefined});
    report('Global sound removed.');
  });
  $('scene-shader-select').onchange = event => {
    const index = event.target.selectedIndex;
    $('scene-shader-source').value = currentObject().shaderEdits?.[index] ?? preview.shaderSources(selected)[index];
  };
  $('scene-shader-source').onchange = event => {
    const source = event.target.value, index = $('scene-shader-select').selectedIndex;
    void run(async () => {
      checkShader(source);
      await changeObject(selected,{shaderEdits:{...currentObject().shaderEdits,[index]:source}});
    },true);
  };
  $('scene-text-shader').onchange = event => {
    const id = selected, shaderAsset = event.target.value || undefined;
    void run(async () => {
      const shader = shaderAsset ? JSON.parse(await files.get(shaderAsset).text()) : undefined;
      await changeObject(id,{shader, shaderAsset});
    });
  };
  function confirmReplaceDraft() {
    const hasDraft = project.objects.length || project.assets.length || project.title !== 'Untitled scene' ||
      project.duration !== newScene().duration;
    return !hasDraft || confirm('Replace the current scene? Save an editable scene ZIP first to keep a copy.');
  }

  if (document.documentElement.dataset.account) {
    collaboration=setupProjects({
      async run(action) {
        const resume=playing;
        await run(action);
        if (resume && active && !playing && !busy) startPlayback();
      },
      previewPose:preview.previewPose, busy:()=>busy, setReadOnly, current:()=>({project,files}),
      async load(next, nextFiles, update) {
        const previous=selected, seconds=time, step=editingStep;
        await replace(next,nextFiles,false,update);
        if (!update) $('scene-ai-mode').value='edit';
        preview.previewPose(null);
        if (update) {
          time=Math.min(seconds,project.duration);
          if (project.objects.some(object=>object.id===previous)) {
            selected=previous;
            preview.select(previous);
            setStep(step);
          }
          preview.setEditable(!readOnly && time===0);
          sync();
        }
      }
    });
    $('scene-storage').textContent='New scenes and imported copies are visible to everyone in the studio.';
    $('scene-ai-mode').value='create';
    $('scene-new').hidden=true;
    $('project-create').hidden=false;
    $('project-create').onclick=()=>run(async()=>{
      const title=prompt('New shared scene name', 'Untitled scene')?.trim();
      if (title) await collaboration.create({...newScene(),title:title.slice(0,100)},new Map());
    });
  }
  $('scene-new').onclick = () => {
    if (!confirmReplaceDraft()) return;
    void run(() => replace(newScene(), new Map()));
  };
  bindUpload('scene-project-import', async file => {
    const imported = await openScene(file);
    if (collaboration) {
      if (!confirm('Create a shared scene visible to everyone in the studio?')) return;
      if (!await collaboration.create(imported.scene,imported.files)) return;
    } else {
      if (!confirmReplaceDraft()) return;
      await replace(imported.scene, imported.files);
    }
    showSection('objects');
    await saveQueue;
    report(imported.scene.title + ' opened.');
  });
  $('scene-export').onclick = () => run(async () => {
    report('Packing scene…');
    await exportScene(project, files);
    report('Scene exported.');
  });
  const sourceDialog = $('scene-source-dialog');
  $('scene-add-object').onclick = () => {
    if (busy || sourceDialog.open) return;
    const sources = [
      ['', 'Empty text object'], ['solid', 'Solid shape'], ['effect:snow', 'Snow emitter'], ['effect:smoke', 'Smoke emitter'],
      ...project.assets.filter(asset => ['font','model','alphabet'].includes(asset.type))
        .map(asset => [asset.id, asset.name])
    ];
    $('scene-source-list').replaceChildren(...sources.map(([source, label]) => {
      const choice = document.createElement('button');
      choice.type = 'button';
      choice.textContent = label;
      choice.onclick = () => {
        sourceDialog.close();
        void run(() => addFromSource(source));
      };
      return choice;
    }));
    sourceDialog.showModal();
  };
  async function addFromSource(source) {
    if (source === 'solid') {
      await addObjects([newObject('shape',{solid:true,name:'Shape ' + (project.objects.length+1)})]);
      setStep(2);
      return;
    }
    if (source === 'effect:snow' || source === 'effect:smoke') {
      const effect = defaultEffect(source.slice(7));
      await addObjects([newObject('effect', {name:effect.type === 'snow' ? 'Snow' : 'Smoke', effect})]);
      setStep(EFFECT_STEP);
      return;
    }
    const asset = project.assets.find(item => item.id === source);
    const type = asset?.type === 'model' ? 'model' : 'shape';
    await addObjects([newObject(type,asset ? {asset:asset.id,name:asset.name.slice(0,100)} : {})]);
    if (asset && type === 'shape') setStep(3);
  }
  $('scene-export-glb').onclick = () => run(async () => {
    report('Exporting GLB…');
    const bytes = await preview.exportGLB(project);
    const name = project.title.replace(/[^a-z0-9_-]+/gi,'-').replace(/^-+|-+$/g,'') || 'scene';
    download(new Blob([bytes],{type:'model/gltf-binary'}),name+'.glb');
    report('GLB exported.');
  });
  $('scene-delete').onclick = () => run(async () => {
    const id = selected;
    const objects = project.objects.filter(object => object.id !== id).map(object => {
      if (object.morph?.target !== id) return object;
      const source = {...object};
      delete source.morph;
      preview.update(source);
      return source;
    });
    const cleaned = pruneUnusedAssets({...project, objects}, files, true);
    preview.remove(id);
    selected = undefined;
    preview.select(undefined);
    commit(cleaned.scene, cleaned.files);
  });
  const currentObject = () => project.objects.find(item => item.id === selected);
  const readVector = name => degrees.map((_, i) => readNumber(objectInput(name + i)));

  function readChangedProperty(object, name) {
    if (name === 'effectType') {
      const type = objectInput(name).value;
      if (!type) return {effect:undefined, effectOffset:undefined};
      return {effect:object.effect ? {...object.effect, type} : defaultEffect(type)};
    }
    if (name.startsWith('effectOffset')) return {effectOffset:readVector('effectOffset')};
    if (object.effect && /^effect(Color|Size|Density|Speed)$/.test(name)) {
      const key=name.slice(6).toLowerCase(), field=objectInput(name);
      return {effect:{...object.effect,[key]:key==='color'?field.value:field.valueAsNumber}};
    }
    const field = objectInput(name);
    if (name==='solid') return {solid:field.checked};
    if (field?.dataset.geometry) {
      const value = field.type === 'number' ? field.valueAsNumber : field.type === 'checkbox' ? field.checked : field.value;
      const geometry = {...object.geometry,[name]:value};
      if (object.geometry?.extrusion==='Shadow' && ['back','side'].includes(name)) return {geometry};
      if (['front','back','side'].includes(name)) return {geometry, shader:undefined, shaderAsset:undefined};
      return {geometry};
    }
    if (['name','shape','color','text','asset'].includes(name)) {
      const value = objectInput(name).value;
      if (name === 'shape') return {shape:value, dimensions:readVector('dimensions')};
      if (name === 'asset') return {asset:value || undefined,shaderEdits:undefined};
      return {[name]:name === 'name' ? value.trim() : value.normalize('NFC')};
    }
    if (['start','end','enter'].includes(name))
      return {[name]:name === 'end' && !objectInput(name).value ? null : objectInput(name).valueAsNumber};
    for (const vector of ['position','rotation','scale','dimensions']) {
      if (name.startsWith(vector)) return {[vector]:readVector(vector)};
    }
    if (['animation','amplitude','frequency','direction'].includes(name))
      return {animation:{type:objectInput('animation').value, amplitude:objectInput('amplitude').valueAsNumber,
        speed:objectInput('frequency').valueAsNumber, direction:objectInput('direction').value}};
    if (object.sound && ['soundVolume','soundLoop'].includes(name))
      return {sound:{...object.sound, volume:name === 'soundVolume' ? volumeGain(objectInput('soundVolume').valueAsNumber) : object.sound.volume,
        loop:objectInput('soundLoop').checked}};
  }

  // Save a completed field edit without requiring navigation or a submit button.
  // Geometry changes still use the guarded async path; lightweight edits commit synchronously.
  function saveObjectProperty(field) {
    const object = currentObject();
    if (!object || busy || !field.name) return;
    if (!field.checkValidity()) { field.reportValidity(); return; }
    if (field.dataset.signedLimit !== undefined && !Number.isFinite(readNumber(field))) {
      report('Enter a valid signed number.', true); return;
    }
    const patch = readChangedProperty(object, field.name);
    if (!patch) return;
    if (playing) pause();
    const keyTime = $('scene-key-time').valueAsNumber;
    const apply = async () => {
      await changeObject(object.id, patch, files, project.assets, Number.isFinite(keyTime) ? keyTime : time);
      report('Object saved.');
    };
    if (['solid','shape','text','asset','dimensions','geometry','effect','effectOffset'].some(name => Object.hasOwn(patch,name))) void run(apply, true);
    else void apply().catch(reportError);
  }
  form.onchange = event => saveObjectProperty(event.target);
  form.onsubmit = event => {
    event.preventDefault();
    document.activeElement?.blur();
  };

  $('scene-key-time').onchange = () => {
    if (currentObject() && $('scene-key-time').checkValidity() && Number.isFinite($('scene-key-time').valueAsNumber))
      loadKey(currentObject(), $('scene-key-time').valueAsNumber);
  };
  function saveKeyframe() {
    const object = currentObject();
    if (!object || busy) return;
    if (playing) pause();
    const fields = [$('scene-key-time'), ...degrees.flatMap((_,i) => [$('keyScale'+i),$('keyPosition'+i),$('keyRotation'+i)])];
    if (fields.some(field => !field.checkValidity() || !Number.isFinite(readNumber(field)))) { report('Enter valid keyframe coordinates and time.', true); return; }
    const seconds = $('scene-key-time').valueAsNumber;
    const key = {time:seconds, easing:$('scene-key-easing').value,
      scale:degrees.map((_, i) => readNumber($('keyScale'+i))),
      position:degrees.map((_, i) => readNumber($('keyPosition'+i))),
      rotation:degrees.map((_, i) => readNumber($('keyRotation'+i)))};
    const patch = keyframePatch(object, key);
    void changeObject(object.id, patch, files, project.assets, seconds).then(() => {
      time = seconds;
      syncTime();
      preview.setEditable(!readOnly && time === 0);
      report('Keyframe saved.');
    }).catch(reportError);
  }
  $('scene-key-transform').onchange = saveKeyframe;
  $('scene-motion').onkeydown = event => {
    if (event.key === 'Enter' && event.target.tagName === 'INPUT') {
      event.preventDefault();
      event.target.blur();
    }
  };
  $('scene-key-easing').onchange = saveKeyframe;
  $('scene-key-add').onclick = saveKeyframe;
  $('scene-key-remove').onclick = () => run(async () => {
    const object = currentObject();
    const seconds = $('scene-key-time').valueAsNumber;
    if (object && Number.isFinite(seconds)) await changeObject(object.id, {keyframes:object.keyframes.filter(k => k.time !== seconds)}, files, project.assets, seconds);
  });

  function readSceneSettings(volumeChanged = false) {
    const settings = {title:$('scene-title').value.trim(), duration:$('scene-duration').valueAsNumber};
    if (project.globalSound) settings.globalSound = {...project.globalSound,
      volume:volumeChanged ? volumeGain($('scene-global-sound-volume').valueAsNumber) : project.globalSound.volume, loop:$('scene-global-sound-loop').checked};
    return settings;
  }

  async function applySceneSettings(patch, nextFiles=files, assets=project.assets) {
    const cleaned = pruneUnusedAssets({...project,...patch,assets}, nextFiles, true);
    const next = validateScene(cleaned.scene);
    checkAssets(next, cleaned.files);
    if (project.globalSound?.asset !== next.globalSound?.asset) {
      preview.setGlobalSound(await preview.buildGlobalSound(next.globalSound, cleaned.files.get(next.globalSound?.asset)));
    } else if (next.globalSound) preview.updateGlobalSound(next.globalSound);
    time = Math.min(time, next.duration);
    commit(next, cleaned.files);
  }

  const settingsForm = $('scene-settings');
  settingsForm.onchange = event => {
    if (busy || event.target.type === 'file' || !settingsForm.checkValidity()) return;
    void applySceneSettings(readSceneSettings(event.target.id === 'scene-global-sound-volume')).then(() => report(collaboration && panel.classList.contains('shared')?'':'Scene settings saved.')).catch(reportError);
  };
  settingsForm.onsubmit = event => {
    event.preventDefault();
    document.activeElement?.blur();
  };

  $('scene-transform').onchange = event => preview.setMode(event.target.value);
  passenger.onchange = () => viewMode.setManual(passenger.checked);
  function togglePlayback() {
    if (!active || busy) return;
    if (playing) { pause(true); preview.setActive(active); return; }
    startPlayback();
  }
  $('scene-play').onclick = togglePlayback;
  $('scene-time').oninput = event => {
    preview.stopAudio();
    time = event.target.valueAsNumber;
    preview.setEditable(!readOnly && !playing && time === 0);
    syncTime();
    if (!playing && currentObject()) loadKey(currentObject(), Math.min(project.duration, Math.round(time * 100) / 100));
  };

  let pendingScene;
  function discardScenePlan() {
    pendingScene=undefined;
    $('scene-ai-review').hidden=true;
  }
  $('scene-ai-cancel').onclick=discardScenePlan;
  $('scene-ai-direction').oninput=discardScenePlan;
  $('scene-ai-mode').onchange=discardScenePlan;
  $('scene-ai-ask').onclick=async () => {
    const direction=$('scene-ai-direction').value.trim();
    const create=$('scene-ai-mode').value==='create';
    if (!direction) return report('Describe the scene first.',true);
    if (!create && readOnly) return report('Open a scene and request control to edit it.',true);
    const state=project;
    discardScenePlan();
    $('scene-ai-ask').disabled=true;
    report('Preparing a scene proposal…');
    try {
      const plan=await ai.suggestScene(sceneContext(state,create),direction);
      if (!plan) return report('');
      if (project!==state || direction!==$('scene-ai-direction').value.trim() || create!==($('scene-ai-mode').value==='create'))
        throw Error('Scene or direction changed. Request a new proposal.');
      pendingScene={state,create,next:proposeScene(state,create,plan)};
      $('scene-ai-plan').textContent=JSON.stringify(plan,null,2);
      $('scene-ai-apply').textContent=create ? (collaboration?'Create shared scene':'Replace local scene') : 'Apply edits';
      $('scene-ai-review').hidden=false;
      report('Review the proposed changes.');
    } catch (error) { reportError(error); }
    finally { $('scene-ai-ask').disabled=false; }
  };
  $('scene-ai-apply').onclick=()=>run(async()=>{
    if (!pendingScene || pendingScene.state!==project) throw Error('Scene changed. Request a new proposal.');
    const {create,next}=pendingScene;
    if (!create && readOnly) throw Error('Request control to edit this scene.');
    if (create && collaboration) {
      const used=pruneUnusedAssets(next,files);
      // Verify font coverage and models before creating a shared project.
      const entries=await buildEntries(used.scene,used.files);
      entries.forEach(preview.disposal);
      if (!await collaboration.create(used.scene,used.files)) return;
    } else {
      if (create && !confirmReplaceDraft()) return;
      await replace(next,files);
    }
    discardScenePlan();
    $('scene-ai-mode').value='edit';
    report('Scene applied.');
  });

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
        ...({shape:['color','text','enter','shape','dimensions'], model:[],effect:[]}[object.type])];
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

  async function restoreScene() {
    if (restored) return;
    if (collaboration) {
      restored = true;
      return collaboration.restoreLink();
    }
    const draft = await restore();
    if (draft) await replace(draft.project, draft.files, false);
    restored = true;

  }

  sync();
  return {
    async attachFont(file, text) {
      if (busy) throw Error('Scene is busy. Please try again.');
      let failure;
      await run(async () => {
        try {
          await restoreScene();
          if (collaboration && !panel.classList.contains('shared')) throw Error('Open or create a scene in Scenes first, then return to Fonts.');
          if (readOnly) throw Error('Request control in Scenes before adding text.');
          const asset = {id:crypto.randomUUID(), type:'font', name:file.name};
          const object = newObject('shape', {asset:asset.id, name:text.slice(0,100), text});
          await addObjects([object], [...project.assets,asset], new Map(files).set(asset.id,file));
          showSection('objects');
          setStep(3);
          await saveQueue;
        } catch (error) { failure = error; }
      });
      if (failure) throw failure;
    },
    async attachVoice(file) {
      if (busy) throw Error('Scene is busy. Please try again.');
      let failure;
      await run(async () => {
        try {
          await restoreScene();
          if (collaboration && !panel.classList.contains("shared")) throw Error("Open or create a scene before attaching audio.");
          if (readOnly) throw Error('Request control in Scenes before attaching audio.');
          if (!confirm('Use this recording as the global sound for “'+project.title+'”? Any existing global track will be replaced.')) return;
          await attachGlobal(file);
          await saveQueue;
        } catch (error) { failure = error; }
      });
      if (failure) throw failure;
      return files.get(project.globalSound?.asset) === file ? project.title : null;
    },
    scene:preview.scene, camera:preview.camera,
    setFullscreen(value) { viewMode.setFullscreen(value); },
    preparePlayback,
    isPassenger:viewMode.isPassenger,
    togglePassengerPlayback() { if (viewMode.isPassenger()) togglePlayback(); },
    setActive(value) {
      active = value;
      preview.setActive(value && !busy);
      if (!value) { pause(); return; }
      collaboration?.refresh();
      if (!restored) void run(restoreScene);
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
