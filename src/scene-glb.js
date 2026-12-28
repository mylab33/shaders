import {textMorphMesh} from './text-morph.js';
import {morphMesh,sampleMorph} from './scene-morph.js?v=morph2';
import {particleExtension,smokeAtlasURL} from './scene-effects.js';
import {extensionName} from './procedural-material.js';
import * as THREE from 'three';
import {clone} from 'three/addons/utils/SkeletonUtils.js';
import {GLTFExporter} from 'three/addons/exporters/GLTFExporter.js';
import {sampleAnimation, sampleMotion} from './scene-motion.js?v=motion-scale1';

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
  const poses = motion ? times.map(time => sampleMotion(object,time)) : [];
  if (motion) {
    add(root,'position',poses.map(pose => pose.position));
    add(root,'quaternion',poses.map(pose => rotation(pose.rotation,true)));
  }
  if (intrinsic) {
    const poses = times.map(time => sampleAnimation(object.animation,time-object.start));
    add(local,'position',poses.map(pose => pose.position));
    add(local,'quaternion',poses.map(pose => rotation(pose.rotation)));
    add(local,'scale',poses.map(pose => pose.scale));
  }
  if (cue || object.keyframes.some(key => key.scale)) add(root,'scale',times.map((time,i) =>
    time < object.start || (object.end !== null && time > object.end) ? [0,0,0] : poses[i]?.scale ?? object.scale));
  if (text && object.enter) {
    const fit = text.scale.toArray();
    add(text,'scale',times.map(time => fit.map(axis =>
      axis*(.6+.4*THREE.MathUtils.smoothstep(time-object.start,0,object.enter)))));
  }
}

// Bind the first imported GLB clip to cloned nodes and align it with the cue.
function addImportedMotion(source,clone,clip,start,duration,tracks) {
  if (!clip?.duration) return;
  const copies=new Map();
  function pair(a,b) {
    copies.set(a,b);
    a.children.forEach((child,i)=>pair(child,b.children[i]));
  }
  pair(source,clone);
  for (const track of clip.tracks) {
    const path=THREE.PropertyBinding.parseTrackName(track.name);
    if (!['position','scale','quaternion'].includes(path.propertyName)) continue;
    const target=copies.get(THREE.PropertyBinding.findNode(source,path.nodeName));
    if (!target) continue;
    const times=new Set([0,start,duration]);
    // Bound sampling for very short imported loops.
    for (let i=Math.ceil(start*30);i<duration*30;i++) times.add(i/30);
    if ((duration-start)/clip.duration * track.times.length < 24000) {
      for (let n=0;start+n*clip.duration<duration;n++) {
        const base=start+n*clip.duration;
        if (n) times.add(Math.max(start,base-.0001));
        for (const t of track.times) if (base+t<duration) times.add(base+t);
      }
    }
    const keys=[...times].sort((a,b)=>a-b), values=[], sample=track.createInterpolant();
    for (const t of keys) values.push(...sample.evaluate(Math.max(0,t-start)%clip.duration));
    const Type=path.propertyName==='quaternion'?THREE.QuaternionKeyframeTrack:THREE.VectorKeyframeTrack;
    tracks.push(new Type(target.uuid+'.'+path.propertyName,keys,values,
      track.getInterpolation()===THREE.InterpolateDiscrete?THREE.InterpolateDiscrete:THREE.InterpolateLinear));
  }
}

// glTF cannot animate triangle indices. Share the moving vertices across
// short intervals and switch only the triangulation with STEP visibility.
function exportTextSurfaces(local,mesh,source,times,weights,tracks) {
  const {start,end,easing} = source.morph;
  const steps = 20;
  const boundary = t => start+(end-start)*(easing==='ease' ? .5-Math.sin(Math.asin(1-2*t)/3) : t);
  for (let i=0;i<=steps;i++) {
    mesh.setOutline(i/steps);
    const geometry = new THREE.BufferGeometry();
    geometry.attributes = mesh.geometry.attributes;
    geometry.morphAttributes = mesh.geometry.morphAttributes;
    geometry.setIndex(new THREE.Uint32BufferAttribute(mesh.geometry.index.array.slice(0,mesh.geometry.drawRange.count),1));
    geometry.groups = mesh.geometry.groups.slice();
    const part = new THREE.Mesh(geometry,mesh.material);
    part.scale.setScalar(i ? 0 : 1);
    local.add(part);
    const keys = [0], scales = [i ? 0 : 1];
    if (i) { keys.push(boundary((i-.5)/steps)); scales.push(1); }
    if (i<steps) { keys.push(boundary((i+.5)/steps)); scales.push(0); }
    tracks.push(new THREE.VectorKeyframeTrack(part.uuid+'.scale',keys,scales.flatMap(v=>[v,v,v]),THREE.InterpolateDiscrete));
    // Keep only the weight samples bracketing this interval.
    const lo = Math.max(0,times.findIndex(t=>t>=(i ? keys[1] : 0))-1);
    const hi = i===steps ? times.length : times.findIndex(t=>t>=keys.at(-1))+2;
    tracks.push(new THREE.NumberKeyframeTrack(part.uuid+'.morphTargetInfluences',times.slice(lo,hi),weights.slice(lo,hi)));
  }
}

function addMorph(scene,entry,destination,duration,tracks,colors) {
  const source = entry.object, target = destination.object;
  const mesh = entry.text ? textMorphMesh(entry,destination) : morphMesh(source,target);
  const root = new THREE.Group(), local = new THREE.Group();
  root.name = source.name;
  scene.add(root);
  root.add(local);
  if (!entry.text) local.add(mesh);
  const {start,end} = source.morph;
  const samples = new Set([...sampleTimes(duration,source),...sampleTimes(duration,target),start,end]);
  const count = Math.max(12,Math.ceil((end-start)*30));
  for (let i=1;i<count;i++) samples.add(start+(end-start)*i/count);
  // Merge overlapping sampling grids at glTF timestamp precision.
  const times = [...samples].sort((a,b)=>a-b).filter((t,i,all) =>
    !i || Math.fround(t) !== Math.fround(all[i-1]));
  const transforms = [root,local].flatMap(node => ['position','quaternion','scale'].map(property =>
    ({node,property,values:[]})));
  const weights = [], materials = [mesh.material].flat();
  const rgba = materials.map(()=>[]);
  for (const time of times) {
    sampleMorph(root,local,mesh,source,target,time);
    if (time < source.start || time > (target.end ?? duration)) root.scale.setScalar(0);
    for (const {node,property,values} of transforms) node[property].toArray(values,values.length);
    weights.push(mesh.morphTargetInfluences[0]);
    materials.forEach((m,i)=>rgba[i].push(...m.color.toArray(),1));
  }
  for (const {node,property,values} of transforms) {
    const Type = property==='quaternion' ? THREE.QuaternionKeyframeTrack : THREE.VectorKeyframeTrack;
    tracks.push(new Type(node.uuid+'.'+property,times,values));
  }
  if (entry.text) exportTextSurfaces(local,mesh,source,times,weights,tracks);
  else tracks.push(new THREE.NumberKeyframeTrack(mesh.uuid+'.morphTargetInfluences',times,weights));
  sampleMorph(root,local,mesh,source,target,0);
  materials.forEach((m,i)=>{
    if (rgba[i].some((v,k)=>v!==rgba[i][k%4])) colors.set(m,{times,rgba:rgba[i]});
  });
}

// Core glTF carries the shape weights. Color animation is optional for players.
function writeMorphColors(writer,colors) {
  for (const [material,{times,rgba}] of colors) {
    const animation = writer.json.animations[0];
    const index = writer.cache.materials.get(material);
    const sampler = animation.samplers.push({
      input:writer.processAccessor(new THREE.Float32BufferAttribute(times,1)),
      output:writer.processAccessor(new THREE.Float32BufferAttribute(rgba,4)),
      interpolation:'LINEAR'
    })-1;
    const pbr = writer.json.materials[index].pbrMetallicRoughness;
    pbr.baseColorFactor ??= [1,1,1,1];
    const pointer = '/materials/'+index+'/pbrMetallicRoughness/baseColorFactor';
    animation.channels.push({sampler,target:{path:'pointer',extensions:{KHR_animation_pointer:{pointer}}}});
    writer.extensionsUsed.KHR_animation_pointer = true;
  }
}

export async function buildSceneGLB(project, entries) {
  const scene = new THREE.Scene();
  scene.name = project.title;
  const camera = new THREE.PerspectiveCamera(55,1,.03,1200);
  camera.name = 'Passenger';
  camera.position.fromArray(project.viewer);
  scene.add(camera);
  const colors = new Map();
  const targets = new Set(project.objects.map(o => o.morph?.target));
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
      if (targets.has(object.id)) continue;
      if (object.morph) {
        addMorph(scene,entries.get(object.id),entries.get(object.morph.target),project.duration,tracks,colors);
        continue;
      }
      const entry = entries.get(object.id);
      const source = object.type === 'model' ? entry.local.children[0] : entry.text ?? (object.solid ? entry.shape : undefined);
      if (!source && !entry.effectNode) continue;
      const content = source ? clone(source) : new THREE.Group();
      if (entry.modelClip) addImportedMotion(source,content,entry.modelClip,object.start,project.duration,tracks);
      if (entry.textFit) content.scale.fromArray(entry.textFit);
      const edges = [];
      content.traverse(node => {
        if (node.userData.particlePreview) { edges.push(node); return; }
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
      if (entry.text && object.solid) local.add(entry.shape.clone());
      if (entry.effectNode) local.add(entry.effectNode.clone(false));
      root.add(local);
      scene.add(root);
      addTracks(root,local,entry.text && content,object,project.duration,tracks);
    }
    if (scene.children.length === 1) throw Error('Add a model or some text with a font before exporting.');
    const animations = tracks.length ? [new THREE.AnimationClip(project.title,project.duration,tracks)] : [];
    const exporter = new GLTFExporter();
    let atlasImage;
    exporter.register(writer => ({
      afterParse() { writeMorphColors(writer,colors); },
      writeNode(node,definition) {
        const e=node.userData.gltfExtensions?.[particleExtension];
        if (!e) return;
        const descriptor={...e,loopSeconds:project.duration};
        if (e.type==='smoke') {
          if (atlasImage===undefined) {
            const image={name:'Smoke',mimeType:'image/png'};
            atlasImage=(writer.json.images ??= []).push(image)-1;
            writer.pending.push(fetch(smokeAtlasURL).then(response=>{
              if(!response.ok) throw Error('Could not load the Smoke texture.');
              return response.blob();
            }).then(blob=>writer.processBufferViewImage(blob)).then(index=>{image.bufferView=index;}));
          }
          descriptor.image=atlasImage;
        }
        (definition.extensions ??= {})[particleExtension]=descriptor;
        delete definition.extras?.gltfExtensions;
        writer.extensionsUsed[particleExtension]=true;
      },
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
