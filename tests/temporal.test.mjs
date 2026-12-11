import test from 'node:test';
import assert from 'node:assert/strict';
import {advanceTime,restoreTemporalSettings,temporalSample,temporalSettings,temporalContract} from '../src/temporal.js';

const s={duration:8,speed:2};
test('speed alone advances or freezes the timeline and playback always wraps',()=>{
 assert.equal(advanceTime(7,1,s),1);
 assert.equal(advanceTime(7,1,{...s,loop:false}),1);
 assert.equal(advanceTime(1,2,{...s,speed:0}),1);
 assert.equal(advanceTime(0,2,{...s,speed:.35}),.7);
});
test('seeking is independent of speed and frame history',()=>{
 assert.deepEqual(temporalSample(3,s),{time:3,phase:3/8});
 assert.deepEqual(temporalSample(11,s),temporalSample(3,s));
 assert.deepEqual(temporalSample(3,{...s,speed:0}),temporalSample(3,s));
});
test('letter phase is stable and sequential phase wraps',()=>{
 assert.deepEqual(temporalSample(7,{...s,phaseMode:'Sequential'},2,8),{time:1,phase:1/8});
 assert.deepEqual(temporalSample(0,{...s,phaseMode:'Random'},0,62,233),temporalSample(0,{...s,phaseMode:'Random'},50,80,233));
 assert.equal(temporalSample(8,s).phase,0);
});
test('older drafts convert playback modes into equivalent speeds',()=>{
 assert.equal(restoreTemporalSettings({...s,animation:'None'}).speed,0);
 assert.equal(restoreTemporalSettings({...s,animation:'Slow'}).speed,.7);
 assert.equal(restoreTemporalSettings({...s,animation:'Dynamic',loop:false}).loop,true);
 assert.equal(restoreTemporalSettings({animation:'Dynamic'}).speed,1);
 assert.equal(restoreTemporalSettings(s).speed,2);
});
test('invalid inputs are bounded and exported contract is explicit',()=>{
 assert.equal(temporalSettings({duration:0,speed:Infinity}).duration,.1);
 assert.equal(temporalSettings({duration:NaN,speed:Infinity}).speed,0);
 const t=temporalContract(s);assert.equal(t.contract,'voxen-time/v1');
 assert.equal(t.animation,'Dynamic');assert.equal(t.loop,true);
 assert.equal(temporalContract({speed:0}).animation,'None');
 assert.equal(t.autoplay,false);assert.equal(t.initialTime,0);
});
