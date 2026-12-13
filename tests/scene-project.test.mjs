import test from 'node:test';
import assert from 'node:assert/strict';
import JSZip from 'jszip';
import {buildSceneArchive, newObject, newScene, openScene, validateScene, pruneUnusedAssets} from '../src/scene-project.js';

test('scene archive preserves portable scene data and binary assets', async () => {
  const scene = newScene();
  scene.title = 'Lima bus';
  scene.assets.push({id:'horn', type:'audio', name:'horn.wav'});
  scene.objects.push(newObject('shape', {
    sound:{asset:'horn',volume:.75,loop:false}, position:[-2, 1, 0], start:1.5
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
  scene.objects[0] = newObject('shape', {sound:{asset:'horn',volume:1,loop:false}, start:2, end:1});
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
  const stillUsed = pruneUnusedAssets({...scene,objects:[second]},files);
  assert.equal(stillUsed.files.has('horn'),true);
  const removed = pruneUnusedAssets({...scene,objects:[]},files);
  assert.equal(removed.files.has('horn'),false);
  assert.deepEqual(removed.scene.assets,[]);
  assert.equal(files.has('horn'),true);
});

test('global sound is persisted as a scene property; unused assets are omitted from the ZIP',async()=>{
  const scene=newScene();
  scene.assets=[
    {id:'ambience',type:'audio',name:'city.wav'},
    {id:'horn',type:'audio',name:'horn.wav'},
    {id:'unused',type:'alphabet',name:'unused.zip'},
    {id:'alphabet',type:'alphabet',name:'type.zip'}
  ];
  scene.globalSound={asset:'ambience',volume:.4,loop:true};
  scene.objects=[newObject('shape',{asset:'alphabet',text:'BUS',sound:{asset:'horn',volume:.8,loop:false}})];
  const files=new Map(scene.assets.map(asset=>[asset.id,new Blob([asset.id])]));
  files.set('untracked',new Blob(['untracked']));
  const cleaned=pruneUnusedAssets(scene,files);
  assert.deepEqual(cleaned.scene.assets.map(x=>x.id),['ambience','horn','alphabet']);
  assert.equal(cleaned.files.has('unused'),false);
  assert.equal(cleaned.files.has('untracked'),false);
  const archive=await buildSceneArchive(scene,files);
  const zip=await JSZip.loadAsync(await archive.arrayBuffer());
  assert.equal(zip.file('assets/unused.zip'),null);
  const restored=await openScene(archive);
  assert.deepEqual(restored.scene.globalSound,scene.globalSound);
  assert.equal(restored.scene.objects.length,1);
  assert.deepEqual([...restored.files.keys()],['ambience','horn','alphabet']);
  const globalOnly=pruneUnusedAssets({...scene,objects:[]},files);
  assert.deepEqual(globalOnly.scene.assets.map(x=>x.id),['ambience']);
  assert.throws(()=>validateScene({...scene,globalSound:{asset:'alphabet',volume:1,loop:true}}),/Invalid global audio/);
  assert.throws(()=>validateScene({...scene,objects:[newObject('audio',{name:'Independent sound',asset:'horn'})]}),/Invalid or duplicate object ID/);
});

test('existing scenes use the fixed passenger position when reopened', () => {
  const legacy = {...newScene(), viewer:[8, 2, -5]};
  assert.deepEqual(validateScene(legacy).viewer, [0, 1.65, 3]);
});

test('shader files stay in the draft and only assigned shaders travel with the project', async () => {
  const shader = {source:'vec4 material(vec3 p, vec2 uv, float t){return vec4(uv,0.,1.);}',
    baseColor:'#ffffff', side:'#777777', scale:1, speed:1, duration:8, phaseMode:'Synchronized', phaseSpread:1};
  const scene = newScene();
  scene.assets = ['used','unused'].map(id => ({id, type:'shader', name:id+'.glsl'}));
  const files = new Map(scene.assets.map(({id}) => [id, new Blob([JSON.stringify(shader)])]));
  assert.equal(pruneUnusedAssets(scene,files,true).files.size,2);
  scene.objects.push(newObject('shape',{shader,shaderAsset:'used'}));
  const restored = await openScene(await buildSceneArchive(scene,files));
  assert.deepEqual([...restored.files.keys()],['used']);
  assert.equal(restored.scene.objects[0].shaderAsset,'used');
  assert.deepEqual(restored.scene.objects[0].shader,shader);
});
