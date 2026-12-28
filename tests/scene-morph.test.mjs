import test from 'node:test';
import assert from 'node:assert/strict';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {newScene,newObject,validateScene,buildSceneArchive,openScene} from '../src/scene-project.js';
import {createScenePreview} from '../src/scene-preview.js';
import {morphWeight} from '../src/scene-morph.js';

function pair() {
  const b = newObject('shape',{shape:'cylinder',position:[4,1,0],color:'#0000ff',scale:[2,1,1]});
  const a = newObject('shape',{color:'#ff0000',morph:{target:b.id,start:1,end:3,easing:'ease'}});
  return {...newScene(),objects:[a,b]};
}

test('scene ZIP preserves the morph and rejects ambiguous pairs or invalid timing',async () => {
  const scene = pair();
  const [a,b] = scene.objects;
  const restored = await openScene(await buildSceneArchive(scene,new Map()));
  assert.deepEqual(restored.scene.objects[0].morph,a.morph);
  for (const patch of [{target:a.id},{target:'missing'},{start:3},{end:11},{easing:'hold'}])
    assert.throws(()=>validateScene({...scene,objects:[{...a,morph:{...a.morph,...patch}},b]}),/morph/);
  for (const patch of [{text:'A'},{type:'model',asset:undefined},{morph:{...a.morph,target:a.id}}])
    assert.throws(()=>validateScene({...scene,objects:[a,{...b,...patch}]}));
  assert.throws(()=>validateScene({...scene,objects:[a,b,newObject('shape',{morph:a.morph})]}),/morph/);
  assert.equal(morphWeight(a.morph,1.5),.15625);
  assert.equal(morphWeight({...a.morph,easing:'linear'},1.5),.25);
});

async function setup(scene) {
  const canvas = {style:{},addEventListener(){},removeEventListener(){},getRootNode(){return this}};
  const preview = createScenePreview({canvas});
  const entries = await Promise.all(scene.objects.map(o=>preview.build(o)));
  preview.replace(entries);
  return {preview,entries};
}

test('seeking in either direction deforms a single volume and editing restores both',async () => {
  const scene = pair();
  const {preview,entries:[a,b]} = await setup(scene);
  for (const time of [4,2,0,2]) {
    preview.frame(time,true,true,false);
    const t = Math.min(1,time/4);
    assert.equal(b.root.visible,false);
    assert.equal(a.shape.visible,false);
    assert.equal(a.tween.visible,true);
    assert.equal(a.tween.morphTargetInfluences[0],t);
    assert.equal(a.root.position.x,4*t);
    assert.equal(a.root.scale.x,1+t);
    assert.equal(a.tween.material.color.b,t);
    const g = a.tween.geometry;
    const corner = attr => {
      for (let i=0;i<attr.count;i++)
        if (attr.getX(i)>.3 && Math.abs(attr.getX(i)-attr.getZ(i))<1e-5) return attr.getX(i);
    };
    assert.equal(corner(g.attributes.position),.5);
    assert.ok(Math.abs(corner(g.morphAttributes.position[0])-Math.SQRT1_2/2)<1e-5);
  }
  preview.frame(0,false,false,false);
  assert.ok(a.shape.visible && b.root.visible && !a.tween.visible);
  preview.update({...a.object,morph:undefined});
  preview.frame(2,true,true,false);
  assert.equal(a.tween,undefined);
  assert.equal(b.root.visible,true);
});

test('exported GLB includes a single animated mesh with shape weights and optional color',async () => {
  globalThis.FileReader=class {async readAsArrayBuffer(blob){this.result=await blob.arrayBuffer();this.onloadend();}};
  const scene = pair();
  const {preview} = await setup(scene);
  const bytes = await preview.exportGLB(scene);
  const result = await new GLTFLoader().parseAsync(bytes,'');
  const json = result.parser.json;
  assert.equal(json.meshes.length,1);
  assert.equal(json.meshes[0].primitives[0].targets.length,1);
  assert.ok(json.extensionsUsed.includes('KHR_animation_pointer'));
  const weights = result.animations[0].tracks.find(t=>t.name.endsWith('morphTargetInfluences'));
  assert.equal(weights.createInterpolant().evaluate(2)[0],.5);
});
