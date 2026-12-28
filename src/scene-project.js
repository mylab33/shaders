import {morphKind} from './scene-morph.js?v=morph2';
import {validEffect} from './scene-effects.js';
import JSZip from 'jszip';
import {download, readZip} from './package.js?v=import-formats1';

export const ASSET_TYPES = {font:'font', alphabet:'zip', model:'glb', audio:'audio', shader:'json'};
const OBJECT_TYPES = ['shape', 'model', 'effect'];
const MAX_ASSET_BYTES = 64 * 1024 * 1024;
const MAX_PROJECT_BYTES = 192 * 1024 * 1024;
const idPattern = /^[a-z0-9-]{1,80}$/;

export function newScene() {
  return {format:'shaderlab-scene', version:2, units:'meters', coordinateSystem:'glTF Y-up',
    title:'Untitled scene', duration:10, viewer:[0, 1.65, 3], assets:[], objects:[]};
}

export const SHAPES = ['square', 'cylinder'];
export const ANIMATIONS = ['static', 'bounce', 'dance', 'flow'];
export function shapeDimensions(shape) {
  return shape === 'rectangle' ? [2, 1, 1] : shape === 'cylinder' ? [1, 2, 1] : [1, 1, 1];
}
export function defaultAnimation() {
  return {type:'static', amplitude:.25, speed:1, direction:'x'};
}
export function newObject(type, fields = {}) {
  const name = {shape:'Object', model:'Model', effect:'Effect'}[type];
  return {id:crypto.randomUUID(), type, name, position:[0, 1, 0], rotation:[0, 0, 0],
    scale:[1, 1, 1], start:0, end:null,
    ...(type === 'shape' ? {shape:fields.shape ?? 'square', dimensions:shapeDimensions(fields.shape ?? 'square'), color:'#719e9a', text:'', enter:0} : {}),
    animation:defaultAnimation(), keyframes:[], ...fields};
}

function number(value, min, max) {
  if (!Number.isFinite(value) || value < min || value > max) throw Error('A scene value is out of range.');
  return value;
}

function vector(value, min, max) {
  if (!Array.isArray(value) || value.length !== 3) throw Error('Invalid scene vector.');
  return value.map(item => number(item, min, max));
}

function string(value, max) {
  if (typeof value !== 'string' || !value.trim() || value.length > max) throw Error('Invalid scene text or name.');
  return value;
}

function colorValue(value) {
  if (typeof value !== 'string' || !/^#[0-9a-f]{6}$/i.test(value)) throw Error('Invalid text color.');
  return value;
}
const geometryLimits = {
  depth:[.001,2],
  bevel:[0,.2],
  radius:[.002,.4],
  segments:[2,32],
  twist:[-720,720],
  taperScale:[20,180],
  taperCurve:[.35,3],
  sweepDistance:[0,2],
  shadowX:[-80,80], shadowY:[-80,80],
  sweepAngle:[-360,360],
  stepCount:[2,9],
  stepShrink:[2,22],
  layerCount:[2,12],
  layerGap:[5,80],
  fluteCount:[4,24],
  fluteDepth:[1,28],
  balloonPuff:[5,80]
};
function validateGeometry(input) {
  const geometry = {};
  if (input.extrusion !== undefined) {
    if (!['Flat','Linear','Bevel','Inflated','Twist','Outline','Taper','Shadow','Sweep','Stepped','Layered','Fluted','Balloon'].includes(input.extrusion))
      throw Error('Invalid extrusion mode.');
    geometry.extrusion = input.extrusion;
  }
  for (const [key,limits] of Object.entries(geometryLimits))
    if (input[key] !== undefined) geometry[key] = number(input[key], ...limits);
  for (const key of ['front','back','side','previewEdgeColor'])
    if (input[key] !== undefined) geometry[key] = colorValue(input[key]);
  if (input.previewEdges !== undefined) geometry.previewEdges = input.previewEdges === true;
  return geometry;
}

export function assetPath({id, type}) {
  if (typeof id !== 'string' || !idPattern.test(id) || !Object.hasOwn(ASSET_TYPES, type)) throw Error('Invalid scene asset.');
  return 'assets/' + id + '.' + ASSET_TYPES[type];
}

export function validateSceneShader(shader) {
  const result = {source:string(shader.source, 262144), baseColor:colorValue(shader.baseColor),
    side:colorValue(shader.side), scale:number(shader.scale,.01,100), speed:number(shader.speed,0,3),
    duration:number(shader.duration,.1,600), phaseSpread:number(shader.phaseSpread,0,1),
    phaseMode:shader.phaseMode};
  if (!['Synchronized','Sequential','Random'].includes(shader.phaseMode)) throw Error('Invalid shader phase.');
  return result;
}

export function validateScene(scene) {
  if (scene?.format !== 'shaderlab-scene' || scene.version !== 2 ||
      scene.units !== 'meters' || scene.coordinateSystem !== 'glTF Y-up' ||
      !Array.isArray(scene.assets) || scene.assets.length > 80 ||
      !Array.isArray(scene.objects) || scene.objects.length > 200) throw Error('Unsupported scene manifest.');
  const ids = new Set();
  const assets = scene.assets.map(({id, type, name}) => {
    assetPath({id, type});
    if (ids.has(id)) throw Error('Duplicate asset ID.');
    ids.add(id);
    return {id, type, name:string(name, 180)};
  });
  const assetTypes = new Map(assets.map(asset => [asset.id, asset.type]));
  function validateSound(sound, label) {
    if (!sound || assetTypes.get(sound.asset) !== 'audio' || typeof sound.loop !== 'boolean')
      throw Error('Invalid ' + label + '.');
    return {asset:sound.asset, volume:number(sound.volume, 0, 2), loop:sound.loop};
  }
  const duration = number(scene.duration, .1, 600);
  ids.clear();
  const objects = scene.objects.map(item => {
    const {id, type, name, asset, text, color, enter} = item;
    if (typeof id !== 'string' || !idPattern.test(id) || ids.has(id) || !OBJECT_TYPES.includes(type))
      throw Error('Invalid or duplicate object ID.');
    ids.add(id);
    const start = number(item.start, 0, duration);
    const end = item.end === null ? null : number(item.end, start, duration);
    const object = {id, type, name:string(name, 100), position:vector(item.position, -1000, 1000),
      rotation:vector(item.rotation, -360000, 360000), scale:vector(item.scale, .001, 1000), start, end};
    if (type === 'shape') {
      if (typeof color !== 'string' || !/^#[0-9a-f]{6}$/i.test(color)) throw Error('Invalid shape color.');
      if (item.solid === true) object.solid = true;
      object.color = color;
      object.shape = item.shape === 'rectangle' ? 'square' : item.shape;
      if (!SHAPES.includes(object.shape)) throw Error('Invalid object shape.');
      object.dimensions = vector(item.dimensions, .001, 1000);
      object.text = text;
      if (typeof object.text !== 'string' || object.text.length > 120) throw Error('Invalid object text.');
      if (item.geometry) object.geometry = validateGeometry(item.geometry);
      if (item.shader) {
        object.shader = validateSceneShader(item.shader);
        if (item.shaderAsset !== undefined) {
          if (assetTypes.get(item.shaderAsset) !== 'shader') throw Error('Missing shader for ' + name + '.');
          object.shaderAsset = item.shaderAsset;
        }
      }
      object.enter = number(enter, 0, 10);
      if (asset !== undefined && asset !== '') {
        if (!['font','alphabet'].includes(assetTypes.get(asset))) throw Error('Missing alphabet for ' + name + '.');
        object.asset = asset;
      }
    } else if (type === 'model') {
      if (item.shaderEdits) {
        object.shaderEdits = {};
        for (const [index,source] of Object.entries(item.shaderEdits)) {
          if (!/^(0|[1-9][0-9]{0,4})$/.test(index)) throw Error('Invalid shader index.');
          object.shaderEdits[index] = string(source,262144);
        }
      }
      const assetType = type;
      if (assetTypes.get(asset) !== assetType) throw Error('Missing asset for ' + name + '.');
      object.asset = asset;
    }
    if (item.sound !== undefined) object.sound = validateSound(item.sound, 'attached audio for ' + name);
    const animation = item.animation;
    if (!animation || !ANIMATIONS.includes(animation.type) || !['x','y','z'].includes(animation.direction)) throw Error('Invalid intrinsic animation.');
    object.animation = {type:animation.type, amplitude:number(animation.amplitude, 0, 10),
      speed:number(animation.speed, 0, 20), direction:animation.direction};
    const keyframes = item.keyframes;
    if (!Array.isArray(keyframes) || keyframes.length > 200) throw Error('Invalid motion keyframes.');
    object.keyframes = keyframes.map(frame => {
      if (!['linear','ease','hold'].includes(frame.easing)) throw Error('Invalid keyframe interpolation.');
      return {time:number(frame.time, 0, duration), position:vector(frame.position, -1000, 1000),
        ...(frame.scale === undefined ? {} : {scale:vector(frame.scale, .001, 1000)}),
        rotation:vector(frame.rotation, -360000, 360000), easing:frame.easing};
    }).sort((a, b) => a.time - b.time);
    if (object.keyframes.some((frame, index, frames) => index && frame.time === frames[index-1].time))
      throw Error('Duplicate motion keyframe time.');
    if (type==='effect' && !item.effect) throw Error('Missing particle effect.');
    if (item.effect) {
      if (!validEffect(item.effect)) throw Error('Invalid particle effect.');
      object.effect = {...item.effect};
      object.effectOffset = vector(item.effectOffset ?? [0,0,0],-1000,1000);
    }
    return object;
  });
  const byId = new Map(objects.map(o => [o.id,o]));
  const paired = new Set();
  for (const item of scene.objects) {
    if (item.morph === undefined) continue;
    const source = byId.get(item.id), target = byId.get(item.morph?.target);
    const kind = morphKind(source,assetTypes);
    if (!kind || kind !== morphKind(target,assetTypes) || source === target || paired.has(source) || paired.has(target))
      throw Error('Pair two shapes or two texts with imported fonts. Remove particle effects and existing morphs first.');
    const {start,end,easing} = item.morph;
    if (!Number.isFinite(start) || !Number.isFinite(end) || start >= end ||
        start < source.start || start > (source.end ?? duration) ||
        end < target.start || end > (target.end ?? duration) || !['linear','ease'].includes(easing))
      throw Error('Start the morph during the first shape’s cue and finish later during the target’s cue.');
    source.morph = {target:target.id,start,end,easing};
    paired.add(source);
    paired.add(target);
  }
  return {...newScene(), title:string(scene.title, 100), duration, assets, objects,
    ...(scene.globalSound !== undefined ? {globalSound:validateSound(scene.globalSound, 'global audio')} : {})};
}

// Assets are implementation details of object and scene properties, not a library.
export function pruneUnusedAssets(scene, files, keepImportedFiles = false) {
  const referenced = new Set([scene.globalSound?.asset,
    ...scene.objects.flatMap(object => [object.asset, object.shaderAsset, object.sound?.asset])]);
  const assets = scene.assets.filter(asset => referenced.has(asset.id) || (keepImportedFiles && ['font','model','shader'].includes(asset.type)));
  const nextFiles = new Map(assets.filter(asset => files.has(asset.id)).map(asset => [asset.id, files.get(asset.id)]));
  return {scene:{...scene, assets}, files:nextFiles};
}

export function checkAssets(scene, files) {
  let total = 0;
  for (const asset of scene.assets) {
    const file = files.get(asset.id);
    if (!file?.size || file.size > MAX_ASSET_BYTES) throw Error(asset.name + ' must be between 1 byte and 64 MB.');
    total += file.size;
    if (total > MAX_PROJECT_BYTES) throw Error('Scene assets are limited to 192 MB in total.');
  }
}

export async function openScene(file) {
  if (file.size > MAX_PROJECT_BYTES + 1024 * 1024) throw Error('Scene archive exceeds 193 MB.');
  const zip = await readZip(await file.arrayBuffer(), 'a ShaderLab scene ZIP');
  const manifest = zip.file('manifest.json');
  if (!manifest) throw Error('Choose a ZIP saved using Export scene ZIP.');
  const descriptor = JSON.parse(await manifest.async('string'));
  if (descriptor?.format !== 'shaderlab-scene') throw Error('Choose a ZIP saved using Export scene ZIP.');
  const {scene} = pruneUnusedAssets(validateScene(descriptor), new Map());
  const files = new Map();
  for (const asset of scene.assets) {
    const entry = zip.file(assetPath(asset));
    if (!entry) throw Error('Missing asset ' + asset.name + '.');
    files.set(asset.id, await entry.async('blob'));
  }
  checkAssets(scene, files);
  return {scene, files};
}

export async function buildSceneArchive(scene, files) {
  const {scene:manifest, files:usedFiles} = pruneUnusedAssets(validateScene(scene), files);
  checkAssets(manifest, usedFiles);
  const zip = new JSZip();
  zip.file('manifest.json', JSON.stringify(manifest, null, 2));
  for (const asset of manifest.assets) zip.file(assetPath(asset), await usedFiles.get(asset.id).arrayBuffer());
  return zip.generateAsync({type:'blob', compression:'DEFLATE'});
}

export async function exportScene(scene, files) {
  const zip = await buildSceneArchive(scene, files);
  const name = scene.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'scene';
  download(zip, name + '.scene.zip');
}
