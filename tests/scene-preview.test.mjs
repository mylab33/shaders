import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {fitTextToDimensions, createScenePreview, soundOffset} from '../src/scene-preview.js';
import {newObject} from '../src/scene-project.js';

const close = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-6, actual + ' != ' + expected);

test('glyph geometry fills both width and height with independent scales and centered depth', () => {
  for (const dimensions of [[1,1,1],[2,1,1],[1,2,1],[4,.5,.02]]) {
    const root = new THREE.Group();
    const glyphA = new THREE.Mesh(new THREE.BoxGeometry(.4,1,.2));
    const glyphB = new THREE.Mesh(new THREE.BoxGeometry(.5,.8,.2));
    glyphA.position.set(.4,.5,0);
    glyphB.position.set(1,.4,0);
    root.add(glyphA,glyphB);
    const fit = fitTextToDimensions(root,dimensions);
    const bounds = new THREE.Box3().setFromObject(root,true);
    const size = bounds.getSize(new THREE.Vector3());
    const center = bounds.getCenter(new THREE.Vector3());
    close(size.x,dimensions[0]);
    close(size.y,dimensions[1]);
    assert.ok(size.z <= dimensions[2]+1e-6);
    center.toArray().forEach(value => close(value,0));
    assert.deepEqual(root.scale.toArray(),fit);
    root.traverse(item=> {item.geometry?.dispose();item.material?.dispose()});
  }
});

test('shape is an editor-only wireframe and disappears during passenger view and playback',async () => {
  const canvas = {style:{},addEventListener(){},removeEventListener(){},getRootNode(){return this}};
  const preview = createScenePreview({canvas});
  for (const shape of ['square','rectangle','cylinder']) {
    const object = newObject('shape',{shape});
    const entry = await preview.build(object);
    preview.insert(entry);
    assert.equal(entry.shape.material.wireframe,true);
    assert.equal(entry.shape.material.depthWrite,false);
    preview.frame(0,false,false,false);
    assert.equal(entry.shape.visible,true);
    preview.setPassenger(true,[0,1.65,3]);
    preview.frame(0,false,true,false);
    assert.equal(entry.shape.visible,false);
    preview.setPassenger(false,[0,1.65,3]);
    preview.frame(1,true,true,false);
    assert.equal(entry.shape.visible,false);
    preview.frame(1,false,true,false);
    assert.equal(entry.shape.visible,true);
    preview.remove(object.id);
  }
});

test('attached sound follows cues, looping and seeks', () => {
  const object = newObject('shape',{start:2,end:8,sound:{asset:'horn',volume:1,loop:true}});
  assert.equal(soundOffset(object,1,2),null);
  assert.equal(soundOffset(object,2,2),0);
  assert.equal(soundOffset(object,5,2),1);
  assert.equal(soundOffset(object,8,2),null);
  object.sound.loop=false;
  assert.equal(soundOffset(object,3,2),1);
  assert.equal(soundOffset(object,4,2),null);
});

test('positional audio is a child of the animated object and follows its world position',async () => {
  const param = () => ({value:1,setTargetAtTime(v){this.value=v}});
  const node = () => ({connect(){},disconnect(){}});
  const panner = {...node(),position:[],setPosition(...xyz){this.position=xyz},setOrientation(){}};
  const sources = [];
  THREE.AudioContext.setContext({
    currentTime:0,state:'running',destination:{},listener:{setPosition(){},setOrientation(){}},
    createGain:()=>({...node(),gain:param()}),
    createPanner:()=>panner,
    async decodeAudioData(){return {duration:2}},
    createBufferSource(){
      const source = {...node(),playbackRate:param(),start(_when,offset){this.offset=offset},stop(){this.stopped=true}};
      sources.push(source);return source;
    }
  });
  const canvas = {style:{},addEventListener(){},removeEventListener(){},getRootNode(){return this}};
  const preview = createScenePreview({canvas});
  const object = newObject('shape',{position:[0,1,0],start:0,end:3,
    animation:{type:'bounce',amplitude:1,speed:1,direction:'x'},
    sound:{asset:'horn',volume:.5,loop:true},
    keyframes:[{time:1,position:[4,1,0],rotation:[0,0,0],easing:'linear'}]});
  const entry = await preview.build(object,undefined,new Blob(['audio']));
  preview.insert(entry);
  assert.equal(entry.sound.parent,entry.local);
  assert.equal(entry.sound.getVolume(),.5);
  assert.equal(entry.sound.getLoop(),true);
  preview.setPassenger(true,[0,1.65,3]);
  preview.frame(.25,true,true,true);
  preview.scene.updateMatrixWorld(true);
  assert.equal(entry.root.visible,true);
  assert.equal(entry.shape.visible,false);
  assert.equal(sources[0].offset,.25);
  close(panner.position[0],1);
  close(panner.position[1],2);
  preview.stopAudio();
  preview.frame(2.5,true,true,true);
  assert.equal(sources[1].offset,.5);
  preview.frame(3,true,true,true);
  assert.equal(entry.sound.isPlaying,false);
  preview.remove(object.id);
});

test('global sound is non-positional, loops independently of camera position, and stops at scene pause',async()=>{
  const param=()=>({value:1,setTargetAtTime(v){this.value=v}});
  const node=()=>({connect(){},disconnect(){}});
  const sources=[];
  THREE.AudioContext.setContext({
    currentTime:0,state:'running',destination:{},listener:{setPosition(){},setOrientation(){}},
    createGain:()=>({...node(),gain:param()}),
    createPanner(){throw Error('Global audio must not use a panner')},
    async decodeAudioData(){return {duration:2}},
    createBufferSource(){
      const source={...node(),playbackRate:param(),start(_when,offset){this.offset=offset},stop(){this.stopped=true}};
      sources.push(source);return source;
    }
  });
  const canvas={style:{},addEventListener(){},removeEventListener(){},getRootNode(){return this}};
  const preview=createScenePreview({canvas});
  const config={asset:'ambience',volume:.4,loop:true};
  const entry=await preview.buildGlobalSound(config,new Blob(['audio']));
  preview.setGlobalSound(entry);
  assert.ok(entry.sound instanceof THREE.Audio);
  assert.equal(entry.sound instanceof THREE.PositionalAudio,false);
  preview.frame(2.5,true,true,true);
  assert.equal(sources[0].offset,.5);
  assert.equal(entry.sound.getVolume(),.4);
  preview.setPassenger(true,[10,1.65,20]);
  preview.frame(3,true,true,true);
  assert.equal(sources.length,1);
  preview.stopAudio();
  assert.equal(entry.sound.isPlaying,false);
  preview.frame(.3,true,true,true);
  assert.equal(sources[1].offset,.3);
  preview.setGlobalSound(undefined);
  assert.equal(entry.sound.isPlaying,false);
});

test('short spatial cue waits for a moving object to reach the spectator and plays once per scene loop', async () => {
  const param = () => ({value:1,setTargetAtTime(v){this.value=v}});
  const node = () => ({connect(){},disconnect(){}});
  const panner = {...node(),position:[],setPosition(...xyz){this.position=xyz},setOrientation(){}};
  const sources = [];
  const context = {
    currentTime:0,state:'suspended',destination:{},
    listener:{position:[],setPosition(...xyz){this.position=xyz},setOrientation(){}},
    async resume(){this.state='running'},
    createGain:()=>({...node(),gain:param()}),
    createPanner:()=>panner,
    async decodeAudioData(){return {duration:.2}},
    createBufferSource(){
      const source={...node(),playbackRate:param(),start(_when,offset){this.offset=offset},stop(){this.stopped=true}};
      sources.push(source);return source;
    }
  };
  THREE.AudioContext.setContext(context);
  const canvas={style:{},addEventListener(){},removeEventListener(){},getRootNode(){return this}};
  const preview=createScenePreview({canvas});
  await preview.resumeAudio();
  assert.equal(context.state,'running');
  const object=newObject('shape',{position:[-20,1.65,3],start:0,end:8,
    sound:{asset:'horn',volume:1,loop:false},
    keyframes:[{time:5,position:[0,1.65,3],rotation:[0,0,0],easing:'linear'},
      {time:8,position:[20,1.65,3],rotation:[0,0,0],easing:'linear'}]});
  const entry=await preview.build(object,undefined,new Blob(['audio']));
  preview.insert(entry);
  preview.setPassenger(true,[0,1.65,3]);
  preview.camera.updateMatrixWorld(true);
  assert.deepEqual(context.listener.position,[0,1.65,3]);
  assert.equal(entry.sound.getRefDistance(),4);
  assert.equal(entry.sound.getDistanceModel(),'inverse');
  preview.frame(0,true,true,true);
  preview.frame(3,true,true,true);
  assert.equal(sources.length,0,'short sound must not be consumed while far away');
  preview.frame(4.5,true,true,true);
  assert.equal(sources.length,1);
  assert.equal(sources[0].offset,0,'play from beginning even long after the object cue');
  preview.scene.updateMatrixWorld(true);
  close(panner.position[0],-2);
  sources[0].onended();
  preview.frame(5,true,true,true);
  preview.frame(6,true,true,true);
  assert.equal(sources.length,1,'one-shot must not restart every frame');
  preview.stopAudio();
  preview.frame(4.5,true,true,true);
  assert.equal(sources.length,2,'next scene loop re-arms the sound');
  preview.frame(8,true,true,true);
  assert.equal(entry.sound.isPlaying,false);
  preview.remove(object.id);
});
