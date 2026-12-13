import test from 'node:test';
import assert from 'node:assert/strict';
import {createFullscreenController,canvasPointer,bindPreviewTaps} from '../src/preview-fullscreen.js';

function fixture({mobile=true,native=true,allowLock=true}={}) {
  const classes = new Set(), events = new Map(), outside = [{inert:false},{inert:false}];
  const calls = [], transitions = [];
  const doc = {
    fullscreenEnabled:native, fullscreenElement:null,
    querySelectorAll:()=>outside, body:{classList:{
      toggle(name,on){if(on)classes.add(name);else classes.delete(name)},
      contains:name=>classes.has(name)}},
    addEventListener(name,fn){events.set(name,fn)},
    async exitFullscreen(){this.fullscreenElement=null;events.get('fullscreenchange')()}
  };
  const container = {async requestFullscreen(){doc.fullscreenElement=this;events.get('fullscreenchange')()}};
  const canvas = {ownerDocument:doc,focus(){},clientWidth:800,clientHeight:400,
    getBoundingClientRect(){return {top:0,left:0,right:400,width:400,height:800}}};
  const orientation = {async lock(mode){calls.push(mode);if(!allowLock)throw Error('denied')},unlock(){calls.push('unlock')}};
  const controller = createFullscreenController({canvas,container,document:doc,orientation,mobile,onChange:value=>transitions.push(value)});
  return {controller,doc,classes,calls,outside,canvas,transitions};
}

test('mobile native fullscreen locks landscape and restores the previous orientation policy on exit',async()=>{
  const f=fixture();
  await f.controller.toggle();
  assert.deepEqual(f.calls,['landscape']);
  assert.equal(f.classes.has('preview-landscape'),true);
  await f.doc.exitFullscreen(); // system back or browser exit
  assert.deepEqual(f.calls,['landscape','unlock']);
  assert.equal(f.classes.has('preview-landscape'),false);
});

test('mobile fullscreen keeps its rotated-canvas fallback when native orientation lock is rejected',async()=>{
  const f=fixture({allowLock:false});
  await f.controller.toggle();
  assert.equal(f.classes.has('preview-landscape'),true);
  assert.deepEqual(canvasPointer(f.canvas,{clientX:350,clientY:100}),{x:100,y:50});
  await f.controller.toggle();
  assert.equal(f.classes.has('preview-landscape'),false);
  assert.deepEqual(f.calls,['landscape']);
});

test('when native fullscreen is unavailable the expanded preview is landscape and reversible',async()=>{
  const f=fixture({native:false});
  await f.controller.toggle();
  assert.equal(f.classes.has('preview-expanded'),true);
  assert.equal(f.classes.has('preview-landscape'),true);
  assert.ok(f.outside.every(el=>el.inert));
  assert.equal(f.controller.closeExpanded(),true);
  assert.ok(f.outside.every(el=>!el.inert));
  assert.equal(f.classes.size,0);
});

test('desktop fullscreen never requests a screen orientation change',async()=>{
  const f=fixture({mobile:false});
  await f.controller.toggle();
  assert.deepEqual(f.calls,[]);
  assert.equal(f.classes.has('preview-landscape'),false);
  assert.deepEqual(canvasPointer(f.canvas,{clientX:350,clientY:100}),{x:350,y:100});
  await f.controller.toggle();
});

test('fullscreen changes emit once per entry and exit for both native and fallback modes',async()=>{
  for (const native of [true,false]) {
    const f=fixture({native});
    await f.controller.toggle();
    assert.equal(f.controller.isActive(),true);
    await f.controller.toggle();
    assert.equal(f.controller.isActive(),false);
    assert.deepEqual(f.transitions,[true,false]);
  }
});

test('passenger taps toggle playback, double taps toggle fullscreen, and drags do neither', t => {
  t.mock.timers.enable({apis:['setTimeout']});
  const listeners = new Map(), calls = [];
  let passenger = true;
  const cancel = bindPreviewTaps({addEventListener:(event, fn)=>listeners.set(event,fn)}, {
    canTap:()=>passenger, onTap:()=>calls.push('playback'), onDoubleTap:()=>calls.push('fullscreen')
  });
  const point = (name, timeStamp, clientX=0) => listeners.get(name)({
    button:0, pointerType:'touch', isPrimary:true, pointerId:1, timeStamp, clientX, clientY:0
  });
  const tap = time => { point('pointerdown',time); point('pointerup',time+10); };
  tap(0); t.mock.timers.tick(351);
  tap(500); t.mock.timers.tick(351);
  tap(1000); tap(1150); t.mock.timers.tick(351);
  point('pointerdown',2000); point('pointermove',2010,30); point('pointerup',2030);
  tap(2500); cancel(); t.mock.timers.tick(351);
  passenger = false;
  tap(3000); t.mock.timers.tick(351);
  assert.deepEqual(calls,['playback','playback','fullscreen']);
});
