import {textMorphMesh} from './text-morph.js';
import {morphMesh,sampleMorph} from './scene-morph.js?v=morph2';
import {effectNode,restoreEffects} from './scene-effects.js';
import {describeMaterial,restoreMaterials} from './procedural-material.js';
import {buildSceneGLB} from './scene-glb.js?v=morph2';
import {parseFont,buildGeometry,buildPreviewEdges} from './geometry.js?v=edges1';
import * as THREE from 'three';
import {sampleMotion, sampleAnimation} from './scene-motion.js?v=motion-scale1';
import {canvasPointer} from './preview-fullscreen.js';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {TransformControls} from 'three/addons/controls/TransformControls.js';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {importPackage} from './package.js?v=import-formats1';
import {DEFAULT_SETTINGS} from './format.js?v=edges1';
import {restoreTemporalSettings, temporalSample} from './temporal.js?v=speed1';

function disposeAudio(sound) {
  if (sound.isPlaying) sound.stop();
  sound.disconnect();
  sound.gain.disconnect();
}

function dispose(root) {
  root.traverse(item => {
    item.geometry?.dispose();
    for (const material of [item.material].flat().filter(Boolean)) {
      for (const value of Object.values(material)) if (value?.isTexture) value.dispose();
      material.dispose();
    }
    if (item instanceof THREE.PositionalAudio) disposeAudio(item);
  });
}

function modelLoader() {
  const manager = new THREE.LoadingManager();
  manager.setURLModifier(url => {
    if (!/^(data|blob):/i.test(url)) throw Error('GLB dependencies must be embedded.');
    return url;
  });
  return new GLTFLoader(manager);
}

// Sound starts with the object's cue, uses local scene time, and follows timeline seeks.
export function soundOffset(object, time, duration) {
  const elapsed = time - object.start;
  if (duration <= 0 || elapsed < 0 || (object.end !== null && time >= object.end)) return null;
  if (object.sound?.loop) return elapsed % duration;
  return elapsed < duration ? elapsed : null;
}

// Local one-shot cues wait until the emitter reaches the listener, rather than
// expiring while the object is still far away. Loops follow the scene clock.
export const SPATIAL_REFERENCE_DISTANCE = 4;
export function spatialSoundOffset(object, time, duration, distance, triggered) {
  if (object.sound?.loop) return soundOffset(object, time, duration);
  if (duration <= 0 || time < object.start || (object.end !== null && time >= object.end)) return null;
  return !triggered && distance <= SPATIAL_REFERENCE_DISTANCE ? 0 : null;
}

// Fit the complete glyph geometry to the container's local X/Y extent.
// The two axes are independent; preserve extrusion relative to height
// unless the available depth requires a smaller Z scale.
export function fitTextToDimensions(text, dimensions) {
  const bounds = new THREE.Box3().setFromObject(text, true);
  const size = bounds.getSize(new THREE.Vector3());
  const center = bounds.getCenter(new THREE.Vector3());
  const [width, height, depth] = dimensions;
  const x = width / Math.max(Number.EPSILON, size.x);
  const y = height / Math.max(Number.EPSILON, size.y);
  const z = size.z > 0 ? Math.min(y, depth / size.z) : y;
  for (const glyph of text.children) glyph.position.sub(center);
  const fit = [x, y, z];
  text.scale.fromArray(fit);
  return fit;
}

export function createScenePreview({canvas, checkShader, makeMaterial, onSelect, onTransform, onPose}) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#111827');
  const camera = new THREE.PerspectiveCamera(55, 1, .03, 1200);
  camera.position.set(5, 4, 7);
  const orbit = new OrbitControls(camera, canvas);
  orbit.target.set(0, 1, 0);
  orbit.enableDamping = true;
  orbit.update();
  orbit.enabled = false;
  const transform = new TransformControls(camera, canvas);
  if (globalThis.matchMedia?.('(pointer:coarse)').matches) transform.setSize(1.3);
  const gizmo = transform.getHelper();
  let remotePose;
  const grid = new THREE.GridHelper(24, 24, '#64948f', '#34445a');
  const light = new THREE.DirectionalLight(0xffffff, 2);
  light.position.set(3, 5, 4);
  scene.add(grid, gizmo, new THREE.HemisphereLight(0xebf9ff, 0x827070, 1.6), light);
  const entries = new Map();
  const ray = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  const alphabetCache = new WeakMap();
  const emitterPosition = new THREE.Vector3(), listenerPosition = new THREE.Vector3();
  let listener, globalSound, active = false, passenger = false, editable = true, selected, start, dragging = false;

  function updateControls() {
    orbit.enabled = active && !passenger && !dragging;
    transform.enabled = active && !passenger && editable;
    grid.visible = !passenger;
    if (transform.enabled && entries.has(selected)) transform.attach(entries.get(selected).root);
    else transform.detach();
  }

  transform.addEventListener('dragging-changed', event => {
    dragging = event.value;
    orbit.enabled = active && !passenger && !dragging;
  });
  function sendTransform(callback) {
    const object = transform.object;
    if (!object) return;
    const round = value => Math.round(value * 1000) / 1000;
    callback?.(selected, {
      position:object.position.toArray().map(round),
      scale:object.scale.toArray().map(value => Math.max(.001, round(value))),
      rotation:[object.rotation.x, object.rotation.y, object.rotation.z].map(value => round(THREE.MathUtils.radToDeg(value)))
    });
  }
  transform.addEventListener('objectChange',()=>{if (dragging) sendTransform(onPose);});
  transform.addEventListener('mouseUp',()=>sendTransform(onTransform));
  canvas.addEventListener('pointerdown', event => {
    if (!active || event.button !== 0) return;
    const point = canvasPointer(canvas, event);
    start = {id:event.pointerId, ...point, gizmo:Boolean(transform.axis)};
    if (passenger) canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener('pointermove', event => {
    if (!passenger || start?.id !== event.pointerId) return;
    const point = canvasPointer(canvas, event);
    camera.rotation.y -= (point.x - start.x) * .004;
    camera.rotation.x = THREE.MathUtils.clamp(camera.rotation.x - (point.y - start.y) * .004, -1.5, 1.5);
    start.x = point.x;
    start.y = point.y;
  });
  canvas.addEventListener('pointercancel', () => { start = undefined; });
  canvas.addEventListener('pointerup', event => {
    const down = start;
    start = undefined;
    if (!active || passenger || down?.id !== event.pointerId || down.gizmo) return;
    const point = canvasPointer(canvas, event);
    if (Math.hypot(point.x - down.x, point.y - down.y) > 5) return;
    pointer.set(point.x / canvas.clientWidth * 2 - 1, 1 - point.y / canvas.clientHeight * 2);
    ray.setFromCamera(pointer, camera);
    let target = ray.intersectObjects([...entries.values()].map(entry => entry.root).filter(root => root.visible), true)[0]?.object;
    while (target && !target.userData.sceneId) target = target.parent;
    onSelect(target?.userData.sceneId);
  });

  function getAlphabet(file) {
    if (!alphabetCache.has(file)) alphabetCache.set(file, importPackage(file, modelLoader()).then(alphabet => {
      checkShader(alphabet.source);
      if (!alphabet.manifest.glyphs.length) throw Error('This alphabet contains no glyphs.');
      return alphabet;
    }).catch(error => {
      alphabetCache.delete(file);
      throw error;
    }));
    return alphabetCache.get(file);
  }

  async function buildText(root, object, file) {
    const alphabet = await getAlphabet(file);
    const {uniforms = {}, faceColors = {}, temporal = {}} = alphabet.parameters;
    const configuration = {...DEFAULT_SETTINGS, ...alphabet.manifest.settings, ...alphabet.parameters, ...temporal,
      baseColor:uniforms.uPrimary ?? alphabet.manifest.settings?.baseColor ?? DEFAULT_SETTINGS.baseColor,
      side:faceColors.side ?? alphabet.manifest.settings?.side ?? DEFAULT_SETTINGS.side,
      scale:uniforms.uScale ?? alphabet.manifest.settings?.scale ?? 1};
    const playback = restoreTemporalSettings(configuration);
    const glyphs = alphabet.manifest.glyphs;
    const indexByChar = new Map(glyphs.map((glyph, index) => [glyph.character, index]));
    const missing = [...new Set([...object.text].filter(char => char !== ' ' && !indexByChar.has(char)))];
    if (missing.length) throw Error('Alphabet lacks ' + missing.join(' ') + '.');
    const animated = [];
    let x = 0;
    for (const char of object.text) {
      if (char === ' ') { x += .34; continue; }
      const glyph = await alphabet.readGlyph(char);
      root.add(glyph);
      const bounds = new THREE.Box3().setFromObject(glyph);
      const material = makeMaterial(alphabet.source, configuration, 0);
      describeMaterial(material,alphabet.source,playback,indexByChar.get(char),glyphs.length,char);
      glyph.traverse(mesh => {
        if (!mesh.isMesh) return;
        for (const previous of [mesh.material].flat()) previous.dispose();
        mesh.material = material;
      });
      glyph.position.set(x - bounds.min.x, -bounds.min.y, 0);
      x += bounds.max.x - bounds.min.x + .065;
      animated.push({material, char, index:indexByChar.get(char)});
    }
    for (const glyph of root.children) glyph.position.x -= x / 2;
    return time => {
      for (const {material, char, index} of animated) {
        const sample = temporalSample(time * playback.speed, playback, index, glyphs.length, char.codePointAt(0));
        material.uniforms.iTime.value = material.uniforms.u_time.value = playback.speed > 0 ? sample.time : 0;
        material.uniforms.u_phase.value = playback.speed > 0 ? sample.phase : 0;
      }
    };
  }

  const fontCache = new WeakMap();
  function getFont(file) {
    if (!fontCache.has(file)) fontCache.set(file, file.arrayBuffer().then(bytes => parseFont(bytes).font));
    return fontCache.get(file);
  }

  function buildFontText(root, object, font) {
    const settings = {...DEFAULT_SETTINGS,...object.geometry};
    const shader = object.shader;
    if (shader) checkShader(shader.source);
    const characters = [...object.text];
    const animated = [];
    let x = 0, previous;
    for (const [index,char] of characters.entries()) {
      const glyph = font.charToGlyph(char);
      if (!glyph.index && char.trim()) throw Error('Font lacks ' + char + '.');
      if (previous) x += font.getKerningValue(previous,glyph) / font.unitsPerEm;
      if (char.trim()) {
        const geometry = buildGeometry(font,char,settings);
        const colors = [settings.front,settings.back,settings.side];
        const materials = colors.map((color,face) => shader && (settings.extrusion!=='Shadow' || face===0)
          ? makeMaterial(shader.source,{...settings,...shader},face,settings.previewEdges)
          : new THREE.MeshStandardMaterial({color,side:THREE.DoubleSide}));
        const mesh = new THREE.Mesh(geometry,materials);
        root.add(mesh);
        const box = glyph.getBoundingBox();
        mesh.position.set(x + (box.x1+box.x2)/(2*font.unitsPerEm), (box.y1+box.y2)/(2*font.unitsPerEm),0);
        if (settings.previewEdges) {
          mesh.add(new THREE.LineSegments(buildPreviewEdges(geometry),
            new THREE.LineBasicMaterial({color:settings.previewEdgeColor ?? '#9ce7e1'})));
        }
        if (shader) {
          const surfaces = materials.filter(material=>material.isShaderMaterial);
          for (const material of surfaces) describeMaterial(material,shader.source,shader,index,characters.length,char);
          animated.push({index,char,materials:surfaces});
        }
      }
      x += (glyph.advanceWidth ?? font.unitsPerEm) / font.unitsPerEm;
      previous = glyph;
    }
    return time => {
      for (const {index,char,materials} of animated) {
        const sample = temporalSample(time*shader.speed,shader,index,characters.length,char.codePointAt(0));
        for (const {uniforms} of materials) {
          uniforms.iTime.value = uniforms.u_time.value = shader.speed ? sample.time : 0;
          uniforms.u_phase.value = shader.speed ? sample.phase : 0;
        }
      }
    };
  }

  async function build(object, file, soundFile, assetType) {
    const root = new THREE.Group();
    root.userData.sceneId = object.id;
    const local = new THREE.Group();
    root.add(local);
    const entry = {root, local, object};
    try {
      if (object.type === 'shape') {
        const [w, h, d] = object.dimensions;
        const geometry = object.shape === 'cylinder'
          ? new THREE.CylinderGeometry(.5, .5, 1, 48).scale(w, h, d)
          : new THREE.BoxGeometry(w, h, d);
        entry.shape = new THREE.Mesh(geometry, object.solid ? new THREE.MeshStandardMaterial({color:object.color}) : new THREE.MeshBasicMaterial({color:object.color, wireframe:true, transparent:true, opacity:.3, depthWrite:false}));
        local.add(entry.shape);
        if (object.asset && object.text.trim()) {
          if (assetType === 'font') entry.font = await getFont(file);
          entry.text = new THREE.Group();
          local.add(entry.text);
          entry.animate = entry.font ? buildFontText(entry.text, object, entry.font) : await buildText(entry.text, object, file);
          entry.textFit = fitTextToDimensions(entry.text, object.dimensions);
        }
      }
      if (object.type === 'model') {
        const result = await modelLoader().parseAsync(await file.arrayBuffer(), '');
        local.add(result.scene);
        entry.particles=restoreEffects(result.scene);
        if (result.animations.length) {
          entry.modelClip=result.animations[0];
          entry.mixer=new THREE.AnimationMixer(result.scene);
          entry.mixer.clipAction(entry.modelClip).play();
        }
        entry.imported = restoreMaterials(result.scene,object.shaderEdits,checkShader,makeMaterial);
      }
      if (object.effect) {
        entry.effectNode=effectNode(object.effect);
        entry.effectNode.position.fromArray(object.effectOffset ?? [0,0,0]);
        local.add(entry.effectNode);
        (entry.particles ??= []).push({mesh:entry.effectNode.children[0],effect:object.effect});
      }
      if (object.sound) {
        entry.sound = await createAudio(object.sound, soundFile, true);
        local.add(entry.sound);
      }
      apply(entry, object);
      return entry;
    } catch (error) {
      dispose(root);
      throw error;
    }
  }

  function apply(entry, object) {
    entry.object = object;
    entry.root.position.fromArray(object.position);
    entry.root.rotation.set(...object.rotation.map(THREE.MathUtils.degToRad));
    entry.root.scale.fromArray(object.scale);
    if (entry.shape) entry.shape.material.color.set(object.color);
    if (entry.sound) {
      entry.sound.setVolume(object.sound.volume);
      entry.sound.setLoop(object.sound.loop);
    }
  }

  function getListener() {
    listener ??= new THREE.AudioListener();
    if (!listener.parent) camera.add(listener);
    return listener;
  }

  async function createAudio(config, file, positional) {
    getListener();
    const buffer = await listener.context.decodeAudioData(await file.arrayBuffer());
    const sound = positional ? new THREE.PositionalAudio(listener) : new THREE.Audio(listener);
    sound.setBuffer(buffer);
    sound.setVolume(config.volume);
    sound.setLoop(config.loop);
    if (positional) {
      sound.setDistanceModel('inverse');
      sound.setRefDistance(SPATIAL_REFERENCE_DISTANCE);
      sound.setRolloffFactor(1);
      sound.setDirectionalCone(360, 360, 1);
    }
    return sound;
  }

  async function buildGlobalSound(config, file) {
    if (!config) return undefined;
    return {config, sound:await createAudio(config, file, false)};
  }

  function setGlobalSound(entry) {
    if (globalSound) disposeAudio(globalSound.sound);
    globalSound = entry;
  }

  function updateGlobalSound(config) {
    if (!globalSound) return;
    globalSound.config = config;
    globalSound.sound.setVolume(config.volume);
    globalSound.sound.setLoop(config.loop);
  }

  function playSound(sound, offset, playing, playAudio) {
    const audible = playing && offset !== null;
    if (!audible && sound.isPlaying) sound.stop();
    if (audible && !sound.isPlaying && playAudio && listener.context.state === 'running') {
      sound.offset = offset;
      sound.play();
    }
  }

  function playSpatialSound(entry, time, playing, playAudio) {
    const {object, sound} = entry;
    if (!playing) return;
    const inCue = time >= object.start && (object.end === null || time < object.end);
    if (!inCue) {
      if (sound.isPlaying) sound.stop();
      entry.soundTriggered = false;
      return;
    }
    if (object.sound.loop) {
      playSound(sound, soundOffset(object, time, sound.buffer.duration), playing, playAudio);
      return;
    }
    // Once a one-shot starts, let it finish naturally even as the object
    // moves away. Do not restart it every rendered frame.
    if (entry.resumeOneShot && playAudio && listener.context.state === 'running') {
      sound.play();
      entry.resumeOneShot = false;
    }
    if (entry.soundTriggered || sound.isPlaying || !playAudio || listener.context.state !== 'running') return;
    sound.getWorldPosition(emitterPosition);
    camera.getWorldPosition(listenerPosition);
    const offset = spatialSoundOffset(object, time, sound.buffer.duration, emitterPosition.distanceTo(listenerPosition), false);
    if (offset !== null) {
      sound.offset = offset;
      sound.play();
      entry.soundTriggered = true;
    }
  }

  function stopAudio(preserveOneShots = false) {
    if (globalSound?.sound.isPlaying) globalSound.sound.stop();
    for (const entry of entries.values()) {
      if (preserveOneShots && entry.sound && !entry.object.sound.loop) {
        if (entry.sound.isPlaying) {
          entry.sound.pause();
          entry.resumeOneShot = true;
        }
      } else {
        if (entry.sound?.isPlaying || entry.resumeOneShot) entry.sound.stop();
        entry.resumeOneShot = false;
        entry.soundTriggered = false;
      }
    }
  }

  return {
    shaderSources:id => entries.get(id)?.imported?.sources ?? [],
    exportGLB:project => buildSceneGLB(project,entries),
    scene, camera, build, getFont, getAlphabet, disposal:entry => dispose(entry.root), stopAudio,
    buildGlobalSound, setGlobalSound, updateGlobalSound,
    async resumeAudio() { const context = getListener().context; if (context.state !== 'running') await context.resume(); },
    setActive(value) { active = value; updateControls(); },
    setEditable(value) { editable = value; updateControls(); },
    setMode(mode) { transform.setMode(mode); },
    setPassenger(value, position) {
      passenger = value;
      camera.rotation.order = 'YXZ';
      if (value) {
        camera.position.fromArray(position);
        camera.rotation.set(0, 0, 0);
      } else {
        camera.position.set(5, 4, 7);
        orbit.target.set(0, 1, 0);
        orbit.update();
      }
      updateControls();
    },
    previewPose(value) {
      remotePose=value && {...value,until:performance.now()+1400};
    },
    select(id) { selected = id; updateControls(); },
    remove(id) {
      const entry = entries.get(id);
      if (!entry) return;
      if (transform.object === entry.root) transform.detach();
      scene.remove(entry.root);
      dispose(entry.root);
      entries.delete(id);
    },
    insert(entry) {
      this.remove(entry.object.id);
      entries.set(entry.object.id, entry);
      scene.add(entry.root);
      updateControls();
    },
    replace(all) {
      for (const id of entries.keys()) this.remove(id);
      for (const entry of all) this.insert(entry);
    },
    update(object) { apply(entries.get(object.id), object); },
    frame(time, playing, previewTiming, playAudio) {
      if (remotePose && performance.now()>remotePose.until) remotePose=null;
      if (!passenger && orbit.enabled) orbit.update();
      if (globalSound) {
        const offset = soundOffset({start:0, end:null, sound:globalSound.config}, time, globalSound.sound.buffer.duration);
        playSound(globalSound.sound, offset, playing, playAudio);
      }
      const targets = new Set();
      for (const entry of entries.values()) {
        const {object, tween} = entry;
        const target = entries.get(object.morph?.target)?.object;
        if (target && (!entry.text || time < object.morph.end)) targets.add(target.id);
        if (tween && (entry.from !== object || entry.to !== target)) {
          tween.removeFromParent();
          dispose(tween);
          entry.tween = undefined;
        }
        if (target && !entry.tween) {
          entry.from = object;
          entry.to = target;
          entry.tween = entry.text ? textMorphMesh(entry,entries.get(target.id)) : morphMesh(object,target);
          entry.local.add(entry.tween);
        }
        if (entry.tween) entry.tween.visible = previewTiming &&
          (!entry.text || (time > object.morph.start && time < object.morph.end));
      }
      for (const entry of entries.values()) {
        const {root, local:group, object, sound, animate, text, textFit, shape} = entry;
        const local = time - object.start;
        if (!dragging) {
          const pose = !playing && time===0 && remotePose?.id===object.id ? remotePose :
            previewTiming ? sampleMotion(object, time) : object;
          root.scale.fromArray(pose.scale);
          root.position.fromArray(pose.position);
          root.rotation.set(...pose.rotation.map(THREE.MathUtils.degToRad));
        }
        const intrinsic = sampleAnimation(object.animation, previewTiming ? local : 0);
        group.position.fromArray(intrinsic.position);
        group.rotation.set(...intrinsic.rotation);
        group.scale.fromArray(intrinsic.scale);
        const visible = local >= 0 && (object.end === null || time <= object.end);
        root.visible = !previewTiming || visible;
        if (shape) shape.visible = object.solid || (!passenger && !playing);
        if (text) text.visible = !entry.tween?.visible;
        if (previewTiming && targets.has(object.id)) root.visible = false;
        if (previewTiming && object.morph && text && time >= object.morph.end) root.visible = false;
        if (entry.tween?.visible) {
          shape.visible = false;
          root.visible = local >= 0 && time <= (entry.to.end ?? Infinity);
          const weight = sampleMorph(root,group,entry.tween,object,entry.to,time);
          entry.tween.setOutline?.(weight);
        }
        entry.mixer?.setTime(Math.max(0,local));
        for (const {mesh,effect} of entry.particles ?? []) mesh.material.uniforms.clock.value=Math.max(0,time)*effect.speed;
        entry.imported?.animate(time);
        if (animate) {
          animate(time);
          const entrance = previewTiming && object.enter ? THREE.MathUtils.smoothstep(local, 0, object.enter) : 1;
          text.scale.fromArray(textFit.map(axis => axis * (.6 + .4 * entrance)));
        }
        if (sound) playSpatialSound(entry, time, playing, playAudio);
      }
    }
  };
}
