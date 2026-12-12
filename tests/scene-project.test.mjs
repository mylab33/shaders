import test from 'node:test';
import assert from 'node:assert/strict';
import JSZip from 'jszip';
import {buildSceneArchive, newObject, newScene, openScene, validateScene, discardUnusedAssets} from '../src/scene-project.js';

test('scene archive preserves portable scene data and binary assets', async () => {
  const scene = newScene();
  scene.title = 'Lima bus';
  scene.assets.push({id:'horn', type:'audio', name:'horn.wav'});
  scene.objects.push(newObject('audio', {
    asset:'horn', position:[-2, 1, 0], start:1.5, volume:.75
  }));
  const files = new Map([['horn', new Blob([new Uint8Array([42, 43, 44])])]]);
  const restored = await openScene(await buildSceneArchive(scene, files));
  assert.deepEqual(restored.scene, scene);
  assert.deepEqual([...new Uint8Array(await restored.files.get('horn').arrayBuffer())], [42, 43, 44]);
});

test('scene rejects unsafe asset IDs, references of the wrong type and reversed cues', () => {
  const scene = newScene();
  scene.assets.push({id:'../horn', type:'audio', name:'horn.wav'});
  assert.throws(() => validateScene(scene), /Invalid scene asset/);
  scene.assets[0].id = 'horn';
  scene.objects.push(newObject('shape', {asset:'horn', text:'SUBE', enter:.2}));
  assert.throws(() => validateScene(scene), /Missing alphabet/);
  scene.objects[0] = newObject('audio', {asset:'horn', volume:1, start:2, end:1});
  assert.throws(() => validateScene(scene), /out of range/);
});

test('opening a scene explains wrong files and wrong ZIP types', async () => {
  await assert.rejects(openScene(new File(['glTF'], 'model.glb')), /scene ZIP.*not a ZIP/);
  const zip = new JSZip();
  zip.file('manifest.json', JSON.stringify({format:'voxen-alphabet', version:1}));
  const bytes = await zip.generateAsync({type:'uint8array'});
  await assert.rejects(openScene(new File([bytes], 'alphabet.zip')), /Export scene ZIP/);
});


test('v2 shapes retain meter dimensions and motion; v1 scenes are rejected', async () => {
  const scene = newScene();
  const cylinder = newObject('shape',{shape:'cylinder',animation:{type:'bounce',amplitude:.5,speed:2,direction:'x'},
    keyframes:[{time:5,position:[1,1,2],rotation:[0,45,0],easing:'ease'}]});
  scene.objects = [cylinder];
  const validated = validateScene(scene);
  assert.deepEqual(validated.objects[0].dimensions,[1,2,1]);
  const restored = await openScene(await buildSceneArchive(scene,new Map()));
  assert.deepEqual(restored.scene,validated);
  assert.deepEqual(newObject('shape',{shape:'rectangle'}).dimensions,[2,1,1]);
  assert.throws(() => validateScene({...scene,version:1}), /Unsupported scene manifest/);
  assert.throws(() => validateScene({...scene,objects:[{...cylinder,keyframes:[...cylinder.keyframes,...cylinder.keyframes]}]}),/Duplicate motion/);
});

test('attached audio is validated, archived locally, and only discarded when no longer referenced', async () => {
  const scene = newScene();
  scene.assets.push({id:'horn',type:'audio',name:'horn.wav'});
  const shape = newObject('shape',{sound:{asset:'horn',volume:.7,loop:true}});
  const second = newObject('shape',{sound:{asset:'horn',volume:.3,loop:false}});
  scene.objects.push(shape,second);
  const bytes = new Uint8Array([1,2,3,4]);
  const files = new Map([['horn',new Blob([bytes])]]);
  const restored = await openScene(await buildSceneArchive(scene,files));
  assert.deepEqual(restored.scene.objects.map(o=>o.sound),[shape.sound,second.sound]);
  assert.deepEqual(new Uint8Array(await restored.files.get('horn').arrayBuffer()),bytes);
  assert.throws(()=>validateScene({...scene,objects:[{...shape,sound:{...shape.sound,asset:'missing'}}]}),/Invalid attached audio/);
  assert.throws(()=>validateScene({...scene,objects:[{...shape,sound:{...shape.sound,loop:'yes'}}]}),/Invalid attached audio/);
  assert.throws(()=>validateScene({...scene,objects:[{...shape,sound:{...shape.sound,volume:3}}]}),/out of range/);
  const stillUsed = discardUnusedAssets({...scene,objects:[second]},files,['horn']);
  assert.equal(stillUsed.files.has('horn'),true);
  const removed = discardUnusedAssets({...scene,objects:[]},files,['horn']);
  assert.equal(removed.files.has('horn'),false);
  assert.deepEqual(removed.scene.assets,[]);
  assert.equal(files.has('horn'),true);
});
