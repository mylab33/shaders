import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import {DEFAULT_SETTINGS} from '../src/format.js';
import {buildGeometry, buildPreviewEdges} from '../src/geometry.js';
import {outlineFont} from '../src/photo-glyphs.js';
import {PROFILE_MODES} from '../src/extrusions.js';
import {glbForGeometry} from '../src/package.js';

const {font}=outlineFont({O:{
 advance:700,contours:[
   [[50,0],[650,0],[650,700],[50,700]],
   [[195,175],[505,175],[505,525],[195,525]]
 ]
}});
const settings={...DEFAULT_SETTINGS,depth:.3,sweepDistance:.1};
const approximately=(value,expected)=>assert.ok(Math.abs(value-expected)<1e-5,`${value} differs from ${expected}`);

function capBounds(geometry,index) {
 const vertices=geometry.getAttribute('position');
 const {start,count}=geometry.groups.find(group=>group.materialIndex===index);
 const box=new THREE.Box3();
 for(let i=start;i<start+count;i++)box.expandByPoint(new THREE.Vector3().fromBufferAttribute(vertices,i));
 return box;
}

test('new profiles are finite, group cap and flank materials and preserve counters', () => {
 const throughCounter=new THREE.Raycaster(new THREE.Vector3(0,0,2),new THREE.Vector3(0,0,-1));
 const throughStroke=new THREE.Raycaster(new THREE.Vector3(0,.22,2),new THREE.Vector3(0,0,-1));
 for(const extrusion of PROFILE_MODES){
  const geometry=buildGeometry(font,'O',{...settings,extrusion});
  assert.deepEqual(geometry.groups.map(group=>group.materialIndex),[0,1,2],extrusion);
  for(const key of ['position','normal','uv']){
   assert.ok(geometry.getAttribute(key).array.every(Number.isFinite),extrusion+' '+key);
  }
  const materials=Array.from({length:3},()=>new THREE.MeshBasicMaterial({side:THREE.DoubleSide}));
  const mesh=new THREE.Mesh(geometry,materials);
  assert.equal(throughCounter.intersectObject(mesh).length,0,extrusion+' through the counter');
  assert.ok(throughStroke.intersectObject(mesh).length>0,extrusion+' through the stroke');
  geometry.dispose();
  materials.forEach(material=>material.dispose());
 }
});

test('taper and sweep transform the back cap, and steps preserve the requested depth', () => {
 const taper=buildGeometry(font,'O',{...settings,extrusion:'Taper',taperScale:55});
 const front=capBounds(taper,0).getSize(new THREE.Vector3());
 const back=capBounds(taper,1).getSize(new THREE.Vector3());
 approximately(back.x/front.x,.55);
 approximately(back.y/front.y,.55);
 taper.dispose();

 const sweep=buildGeometry(font,'O',{...settings,extrusion:'Sweep',sweepAngle:90});
 const offset=capBounds(sweep,1).getCenter(new THREE.Vector3()).sub(capBounds(sweep,0).getCenter(new THREE.Vector3()));
 approximately(offset.y,.1);
 approximately(offset.x,0);
 sweep.dispose();

 const stepped=buildGeometry(font,'O',{...settings,extrusion:'Stepped',stepCount:5,stepShrink:20});
 const ratio=capBounds(stepped,1).getSize(new THREE.Vector3()).x/capBounds(stepped,0).getSize(new THREE.Vector3()).x;
 approximately(ratio,.8**4);
 stepped.computeBoundingBox();
 approximately(stepped.boundingBox.max.z-stepped.boundingBox.min.z,.3);
 stepped.dispose();
});

test('layered faces are spaced, flutes subdivide the flanks, and Balloon bows both caps', () => {
 const layers=buildGeometry(font,'O',{...settings,extrusion:'Layered',layerCount:4,layerGap:50});
 const vertices=layers.getAttribute('position');
 const front=layers.groups.find(group=>group.materialIndex===0);
 const heights=new Set(Array.from({length:front.count},(_,i)=>vertices.getZ(i+front.start)));
 assert.equal(heights.size,4);
 layers.computeBoundingBox();
 approximately(layers.boundingBox.max.z-layers.boundingBox.min.z,.3);
 layers.dispose();

 const plain=buildGeometry(font,'O',{...settings,extrusion:'Linear'});
 const fluted=buildGeometry(font,'O',{...settings,extrusion:'Fluted'});
 assert.ok(fluted.getAttribute('position').count>plain.getAttribute('position').count);
 plain.dispose();
 fluted.dispose();

 const balloon=buildGeometry(font,'O',{...settings,extrusion:'Balloon'});
 const frontCap=capBounds(balloon,0),backCap=capBounds(balloon,1);
 assert.ok(frontCap.max.z-frontCap.min.z>.03);
 assert.ok(backCap.max.z-backCap.min.z>.03);
 balloon.dispose();
});

test('each new profile exports as GLB', async () => {
 globalThis.FileReader ??= class {
  async readAsArrayBuffer(blob){this.result=await blob.arrayBuffer();this.onloadend?.();}
 };
 for(const extrusion of PROFILE_MODES){
  const geometry=buildGeometry(font,'O',{...settings,extrusion});
  const glb=await glbForGeometry(geometry,'O',settings);
  assert.equal(new DataView(glb).getUint32(0,true),0x46546c67,extrusion);
  geometry.dispose();
 }
});


test('preview outlines preserve the counter and both rims without triangulation lines', () => {
 const geometry=buildGeometry(font,'O',{extrusion:'Linear'});
 geometry.computeBoundingBox();
 approximately(geometry.boundingBox.max.z-geometry.boundingBox.min.z,.1);
 const edges=buildPreviewEdges(geometry);
 const points=edges.getAttribute('position');
 const rungs=new Map();
 for(let i=0;i<points.count;i+=2){
  const first=points.getZ(i),last=points.getZ(i+1);
  if(Math.abs(first-last)>1e-6)continue;
  const onContour=Math.abs(points.getX(i)-points.getX(i+1))<1e-6||
    Math.abs(points.getY(i)-points.getY(i+1))<1e-6;
  assert.ok(onContour,'rim segment follows the outline');
  const x=points.getX(i),y=points.getY(i);
  if(Math.abs(x)<.16&&Math.abs(y)<.18)rungs.set(Math.sign(first),true);
 }
 assert.deepEqual([...rungs.keys()].sort(),[-1,1]);
 edges.dispose();
 geometry.dispose();

 const balloon=buildGeometry(font,'O',{...settings,extrusion:'Balloon'});
 const roundedEdges=buildPreviewEdges(balloon);
 assert.ok(roundedEdges.getAttribute('position').count>0);
 roundedEdges.dispose();
 balloon.dispose();
});

test('Shadow offsets the back cap independently on each axis without scaling it',()=>{
 const geometry=buildGeometry(font,'O',{...settings,extrusion:'Shadow',shadowX:45,shadowY:-30});
 const front=capBounds(geometry,0),back=capBounds(geometry,1);
 for(const bound of ['min','max']){
  approximately(back[bound].x-front[bound].x,settings.depth);
  approximately(back[bound].y-front[bound].y,-settings.depth/Math.sqrt(3));
 }
 geometry.dispose();
});
