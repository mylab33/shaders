import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import opentype from 'opentype.js';
import {createScenePreview} from '../src/scene-preview.js';
import {newScene,newObject,buildSceneArchive,openScene,validateScene} from '../src/scene-project.js';

function fontBlob(letter) {
  const path = new opentype.Path();
  path.moveTo(0,0);
  path.lineTo(0,700);
  if (letter==='O') {
    path.lineTo(600,700); path.lineTo(600,0); path.close();
    path.moveTo(150,175); path.lineTo(450,175); path.lineTo(450,525); path.lineTo(150,525);
  } else path.lineTo(350,0);
  path.close();
  const font = new opentype.Font({familyName:'Test '+letter,styleName:'Regular',unitsPerEm:1000,ascender:800,descender:-200,
    glyphs:[new opentype.Glyph({name:'.notdef',advanceWidth:500,path:new opentype.Path()}),
      new opentype.Glyph({name:letter,unicode:letter.codePointAt(0),advanceWidth:650,path})]});
  return new Blob([font.toArrayBuffer()]);
}

async function setup() {
  const project = newScene();
  project.assets = ['first','second'].map(id=>({id,type:'font',name:id+'.otf'}));
  const files = new Map([['first',fontBlob('O')],['second',fontBlob('A')]]);
  const b = newObject('shape',{asset:'second',text:'AAA',dimensions:[6,2,.25],position:[4,0,0],
    geometry:{extrusion:'Linear',depth:.5,front:'#0000ff'}});
  const a = newObject('shape',{asset:'first',text:'O',dimensions:[2,1,1],position:[0,0,0],
    geometry:{extrusion:'Flat',front:'#ff0000'},morph:{target:b.id,start:1,end:3,easing:'linear'}});
  project.objects=[a,b];
  const saved = await openScene(await buildSceneArchive(project,files));
  const canvas = {style:{},addEventListener(){},removeEventListener(){},getRootNode(){return this}};
  const preview = createScenePreview({canvas});
  const entries = await Promise.all(saved.scene.objects.map(o=>preview.build(o,saved.files.get(o.asset),null,'font')));
  preview.replace(entries);
  return {scene:saved.scene,preview,entries};
}

test('font morph fits both texts, preserves holes and replaces only the active pair while seeking',async ()=>{
  const {scene,preview,entries:[a,b]}=await setup();
  assert.equal(scene.assets.length,2);
  assert.throws(()=>validateScene({...scene,assets:scene.assets.map(asset=>({...asset,type:'alphabet'}))}),/morph/i);
  assert.throws(()=>validateScene({...scene,objects:[a.object,{...b.object,text:''}]}),/morph/i);
  preview.frame(0,true,true,false);
  assert.ok(a.text.visible && !a.tween.visible && !b.root.visible);
  const g=a.tween.geometry;
  const size=attr=>new THREE.Box3().setFromBufferAttribute(attr).getSize(new THREE.Vector3()).toArray();
  assert.deepEqual(size(g.attributes.position),[2,1,0]);
  assert.deepEqual(size(g.morphAttributes.position[0]),[6,2,.25]);
  const point=i=>new THREE.Vector3().fromBufferAttribute(g.attributes.position,g.index.getX(i));
  let area=0;
  for (let i=0;i<g.groups[0].count;i+=3) area+=new THREE.Triangle(point(i),point(i+1),point(i+2)).getArea();
  assert.ok(Math.abs(area-1.5)<1e-5);
  for (const t of [2,2.9,1.1,2]) {
    preview.frame(t,false,true,false);
    assert.ok(a.tween.visible && !a.text.visible && !b.root.visible);
    assert.equal(a.tween.morphTargetInfluences[0],(t-1)/2);
    assert.equal(a.root.position.x,2*(t-1));
    assert.equal(a.tween.material[0].color.b,(t-1)/2);
    assert.ok(g.index.array.slice(0,g.drawRange.count).every(index=>index<g.attributes.position.count));
  }
  preview.frame(3,true,true,false);
  assert.ok(!a.root.visible && b.root.visible && b.text.visible);
  preview.frame(0,false,false,false);
  assert.ok(a.root.visible && a.text.visible && b.root.visible && !a.tween.visible);
});

test('export before playback animates font outlines and displays one triangulation at a time',async ()=>{
  globalThis.FileReader=class {async readAsArrayBuffer(blob){this.result=await blob.arrayBuffer();this.onloadend();}};
  const {preview,scene}=await setup();
  const result=await new GLTFLoader().parseAsync(await preview.exportGLB(scene),'');
  const mixer=new THREE.AnimationMixer(result.scene);
  mixer.clipAction(result.animations[0]).play();
  for (const [time,weight] of [[0,0],[2,.5],[4,1]]) {
    mixer.setTime(time);
    result.scene.updateMatrixWorld(true);
    const visible=[];
    result.scene.traverse(node=>{
      if (node.isMesh && node.matrixWorld.determinant()) visible.push(node);
    });
    assert.equal(visible.length,3);
    assert.ok(visible.every(node=>node.morphTargetInfluences[0]===weight));
  }
});
