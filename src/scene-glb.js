import {extensionName} from './procedural-material.js';
import * as THREE from 'three';
import {clone} from 'three/addons/utils/SkeletonUtils.js';
import {GLTFExporter} from 'three/addons/exporters/GLTFExporter.js';
import {sampleAnimation, sampleMotion} from './scene-motion.js?v=scene-loop1';

function rotation(values, degrees = false) {
  const angles = degrees ? values.map(THREE.MathUtils.degToRad) : values;
  return new THREE.Quaternion().setFromEuler(new THREE.Euler(...angles)).toArray();
}

// Sample the same motion functions as the preview, including exact cue boundaries.
function sampleTimes(duration, object) {
  const times = new Set([0,duration,object.start,...object.keyframes.map(key => key.time)]);
  if (object.end !== null) times.add(object.end);
  for (const key of object.keyframes)
    if (key.easing === 'hold' && key.time > 0) times.add(Math.max(0,key.time-.0001));
  if (object.start > 0) times.add(Math.max(0,object.start-.0001));
  if (object.end !== null && object.end < duration) times.add(Math.min(duration,object.end+.0001));
  const motionEnd = object.keyframes.at(-1)?.time ?? 0;
  const intrinsic = object.animation.type !== 'static' && object.animation.speed > 0;
  const end = Math.min(duration,object.end ?? duration);
  const sampleRange = (start,stop,fps) => {
    for (let i=Math.ceil(start*fps); i<stop*fps; i++) times.add(i/fps);
    if (stop >= start) times.add(stop);
  };
  if (motionEnd) sampleRange(0,motionEnd,30);
  if (intrinsic) sampleRange(object.start,end,Math.max(30,Math.ceil(object.animation.speed*12)));
  else if (object.enter) sampleRange(object.start,Math.min(end,object.start+object.enter),30);
  return [...times].sort((a,b) => a-b);
}

function addTracks(root, local, text, object, duration, tracks) {
  const motion = object.keyframes.length > 0;
  const intrinsic = object.animation.type !== 'static' && object.animation.speed > 0;
  const cue = object.start > 0 || object.end !== null;
  if (!(motion || intrinsic || cue || (text && object.enter))) return;
  const times = sampleTimes(duration,object);
  const add = (node,property,values) => {
    const Type = property === 'quaternion' ? THREE.QuaternionKeyframeTrack : THREE.VectorKeyframeTrack;
    tracks.push(new Type(node.uuid+'.'+property,times,values.flat()));
  };
  if (motion) {
    const poses = times.map(time => sampleMotion(object,time));
    add(root,'position',poses.map(pose => pose.position));
    add(root,'quaternion',poses.map(pose => rotation(pose.rotation,true)));
  }
  if (intrinsic) {
    const poses = times.map(time => sampleAnimation(object.animation,time-object.start));
    add(local,'position',poses.map(pose => pose.position));
    add(local,'quaternion',poses.map(pose => rotation(pose.rotation)));
    add(local,'scale',poses.map(pose => pose.scale));
  }
  if (cue) add(root,'scale',times.map(time =>
    time < object.start || (object.end !== null && time > object.end) ? [0,0,0] : object.scale));
  if (text && object.enter) {
    const fit = text.scale.toArray();
    add(text,'scale',times.map(time => fit.map(axis =>
      axis*(.6+.4*THREE.MathUtils.smoothstep(time-object.start,0,object.enter)))));
  }
}

export async function buildSceneGLB(project, entries) {
  const scene = new THREE.Scene();
  scene.name = project.title;
  const camera = new THREE.PerspectiveCamera(55,1,.03,1200);
  camera.name = 'Passenger';
  camera.position.fromArray(project.viewer);
  scene.add(camera);
  const tracks = [], fallbacks = new Map();
  const fallback = material => {
    if (!material.isShaderMaterial) return material;
    const descriptor = material.userData.procedural;
    const key = descriptor ? JSON.stringify(descriptor) : material;
    if (!fallbacks.has(key)) {
      const color = material.uniforms.uPrimary?.value ?? material.uniforms.uFaceTint?.value;
      const fallback = new THREE.MeshStandardMaterial({color,side:material.side});
      if (descriptor) fallback.userData.procedural = descriptor;
      fallbacks.set(key,fallback);
    }
    return fallbacks.get(key);
  };
  try {
    for (const object of project.objects) {
      const entry = entries.get(object.id);
      const source = object.type === 'model' ? entry.local.children[0] : entry.text;
      if (!source) continue;
      const content = clone(source);
      if (entry.textFit) content.scale.fromArray(entry.textFit);
      const edges = [];
      content.traverse(node => {
        if (entry.text && node.isLineSegments) edges.push(node);
        if (node.material) node.material = Array.isArray(node.material) ? node.material.map(fallback) : fallback(node.material);
      });
      edges.forEach(node => node.removeFromParent());
      const root = new THREE.Group(), local = new THREE.Group();
      root.name = object.name;
      root.position.fromArray(object.position);
      root.quaternion.fromArray(rotation(object.rotation,true));
      root.scale.fromArray(object.scale);
      local.add(content);
      root.add(local);
      scene.add(root);
      addTracks(root,local,entry.text && content,object,project.duration,tracks);
    }
    if (scene.children.length === 1) throw Error('Add a model or some text with a font before exporting.');
    const animations = tracks.length ? [new THREE.AnimationClip(project.title,project.duration,tracks)] : [];
    const exporter = new GLTFExporter();
    exporter.register(writer => ({
      writeMaterialAsync(material,definition) {
        const descriptor = material.userData.procedural;
        if (!descriptor) return;
        (definition.extensions ??= {})[extensionName] = descriptor;
        if (definition.extras) {
          delete definition.extras.procedural;
          if (!Object.keys(definition.extras).length) delete definition.extras;
        }
        writer.extensionsUsed[extensionName] = true;
      }
    }));
    return await exporter.parseAsync(scene,{binary:true,onlyVisible:false,animations});
  } finally {
    for (const material of fallbacks.values()) material.dispose();
  }
}
