import test from 'node:test';
import assert from 'node:assert/strict';
import {keyframePatch} from '../src/scene-editor.js';
import {newScene,newObject,validateScene,buildSceneArchive,openScene} from '../src/scene-project.js';
import {createScenePreview} from '../src/scene-preview.js';

test('signed keyframe changes upsert the frame without changing other object properties', () => {
  let object = newObject('shape',{name:'Bus'});
  const first = {time:2,position:[-4,1,-2],rotation:[0,-90,0],easing:'linear'};
  object = {...object,...keyframePatch(object, first)};
  const second = {...first,time:4,position:[-8,1,0]};
  object = {...object,...keyframePatch(object,second)};
  const edited = {...first,position:[-7,1,-2],easing:'ease'};
  object = {...object,...keyframePatch(object,edited)};
  const scene = validateScene({...newScene(),objects:[object]});
  assert.deepEqual(scene.objects[0].keyframes,[edited,second]);
  assert.equal(scene.objects[0].name,'Bus');
  assert.deepEqual(scene.objects[0].position,[0,1,0]);
  const origin = {...edited,time:0};
  const patch = keyframePatch(object,origin);
  assert.deepEqual(patch.position,origin.position);
  assert.deepEqual(patch.rotation,origin.rotation);
});

test('text can be saved before its alphabet is imported', async () => {
  const object = newObject('shape',{text:'BUS'});
  const scene = {...newScene(),objects:[object]};
  const restored = await openScene(await buildSceneArchive(scene,new Map()));
  assert.equal(restored.scene.objects[0].text,'BUS');
  const canvas = {style:{},addEventListener(){},removeEventListener(){},getRootNode(){return this}};
  const preview = createScenePreview({canvas});
  const entry = await preview.build(object);
  assert.ok(entry.shape);
  assert.equal(entry.text,undefined);
  preview.insert(entry);
  preview.remove(object.id);
});
