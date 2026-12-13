import test from 'node:test';
import assert from 'node:assert/strict';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {effectNode,defaultEffect,validEffect,restoreEffects,particleExtension} from '../src/scene-effects.js';
import {newObject,newScene,validateScene} from '../src/scene-project.js';
import {buildSceneGLB} from '../src/scene-glb.js';

test('a seed reproduces snow and smoke with bounded quad counts',()=>{
  for(const type of ['snow','smoke']){
    const effect={...defaultEffect(type),seed:1729,density:53};
    const mesh=effectNode(effect).children[0], copy=effectNode(effect).children[0];
    assert.deepEqual(mesh.geometry.attributes.center.array,copy.geometry.attributes.center.array);
    assert.equal(mesh.geometry.index.count,53*6);
    assert.equal(validEffect({...effect,density:513}),false);
    assert.equal(validEffect({...effect,speed:-1}),false);
  }
});
test('effect-only GLB stores an optional node descriptor and keeps its animated parent',async()=>{
  globalThis.FileReader=class {async readAsArrayBuffer(blob){this.result=await blob.arrayBuffer();this.onloadend();}};
  const effect=defaultEffect('snow');
  const object=newObject('shape',{effect,effectOffset:[-.4,0,0]});
  object.animation.type='bounce';
  const scene=validateScene({...newScene(),objects:[object]});
  const node=effectNode(effect);node.position.fromArray(object.effectOffset);
  const bytes=await buildSceneGLB(scene,new Map([[object.id,{effectNode:node}]]));
  const imported=await new GLTFLoader().parseAsync(bytes,'');
  const definition=imported.parser.json;
  assert.deepEqual(definition.extensionsUsed,[particleExtension]);
  assert.equal(definition.extensionsRequired,undefined);
  assert.equal(definition.meshes,undefined);
  assert.ok(definition.animations[0].channels.length);
  const restored=restoreEffects(imported.scene);
  assert.equal(restored.length,1);
  assert.equal(restored[0].effect.seed,effect.seed);
  assert.deepEqual(restored[0].mesh.parent.position.toArray(),object.effectOffset);
});
