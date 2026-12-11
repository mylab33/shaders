import test from 'node:test';
import assert from 'node:assert/strict';
import {buildSceneArchive, newObject, newScene, openScene, validateScene} from '../src/scene-project.js';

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
  scene.objects.push(newObject('text', {asset:'horn', text:'SUBE', enter:.2}));
  assert.throws(() => validateScene(scene), /Missing asset/);
  scene.objects[0] = newObject('audio', {asset:'horn', volume:1, start:2, end:1});
  assert.throws(() => validateScene(scene), /out of range/);
});
