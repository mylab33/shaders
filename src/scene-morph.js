import * as THREE from 'three';
import {sampleMotion, sampleAnimation} from './scene-motion.js?v=motion-scale1';

export function morphKind(object,assetTypes) {
  if (object?.type !== 'shape' || object.effect) return;
  if (!object.text.trim()) return 'shape';
  if (assetTypes.get(object.asset)==='font') return 'text';
}

// Each side has its own normals so corners stay sharp on the box. Both
// profiles share cap vertices and perimeter angles, including all four corners.
function profile(object) {
  const geometry = new THREE.CylinderGeometry(.5,.5,1,48).toNonIndexed();
  const {position,normal} = geometry.attributes;
  if (object.shape === 'square') {
    for (let i=0; i<position.count; i++) {
      const x=position.getX(i), z=position.getZ(i);
      const radius=Math.max(Math.abs(x),Math.abs(z));
      if (radius) position.setXYZ(i,x*.5/radius,position.getY(i),z*.5/radius);
    }
    geometry.computeVertexNormals();
  }
  geometry.scale(...object.dimensions);
  return {position,normal};
}

export function morphMesh(source, target) {
  const a=profile(source), b=profile(target);
  const geometry=new THREE.BufferGeometry();
  for (const name of ['position','normal']) {
    geometry.setAttribute(name,a[name]);
    geometry.morphAttributes[name]=[b[name]];
  }
  return new THREE.Mesh(geometry,new THREE.MeshStandardMaterial({color:source.color}));
}

export function morphWeight({start,end,easing},time) {
  const t=THREE.MathUtils.clamp((time-start)/(end-start),0,1);
  return easing==='ease' ? t*t*(3-2*t) : t;
}

function applyPose(node,a,b,t,unit) {
  node.position.fromArray(a.position).lerp(new THREE.Vector3(...b.position),t);
  node.scale.fromArray(a.scale).lerp(new THREE.Vector3(...b.scale),t);
  const orientation=pose=>new THREE.Euler(...pose.rotation.map(value=>value*unit));
  node.quaternion.setFromEuler(orientation(a)).slerp(new THREE.Quaternion().setFromEuler(orientation(b)),t);
}

export function sampleMorph(root,local,mesh,source,target,time) {
  const t=morphWeight(source.morph,time);
  applyPose(root,sampleMotion(source,time),sampleMotion(target,time),t,Math.PI/180);
  const animation=o=>sampleAnimation(o.animation,time-o.start);
  applyPose(local,animation(source),animation(target),t,1);
  mesh.morphTargetInfluences[0]=t;
  if (mesh.setTextWeight) {
    mesh.setTextWeight(t);
    const entrance=o=>o.enter ? .6+.4*THREE.MathUtils.smoothstep(time-o.start,0,o.enter) : 1;
    local.scale.multiplyScalar(THREE.MathUtils.lerp(entrance(source),entrance(target),t));
  } else mesh.material.color.set(source.color).lerp(new THREE.Color(target.color),t);
  return t;
}
