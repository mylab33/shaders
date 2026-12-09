import test from 'node:test';
import assert from 'node:assert/strict';
import {advanceTime,temporalSample,temporalSettings,temporalContract} from '../src/temporal.js';
const s={animation:'Dynamic',duration:8,speed:2,loop:true};
test('elapsed time, speed, wrap and clamp',()=>{
 assert.equal(advanceTime(7,1,s),1);
 assert.equal(advanceTime(7,1,{...s,loop:false}),8);
 assert.equal(advanceTime(1,2,{...s,animation:'None'}),1);
 assert.equal(advanceTime(0,2,{...s,animation:'Slow'}),1.4);
});
test('seeking is independent of frame history',()=>{
 assert.deepEqual(temporalSample(3,s),{time:3,phase:3/8});
 assert.deepEqual(temporalSample(11,s),temporalSample(3,s));
 assert.deepEqual(temporalSample(3,{...s,animation:'None',phaseMode:'Sequential'},3,8),{time:0,phase:0});
});
test('letter phase is stable and sequential phase wraps',()=>{
 assert.deepEqual(temporalSample(7,{...s,phaseMode:'Sequential'},2,8),{time:1,phase:1/8});
 assert.deepEqual(temporalSample(0,{...s,phaseMode:'Random'},0,62,233),temporalSample(0,{...s,phaseMode:'Random'},50,80,233));
 assert.equal(temporalSample(8,{...s,loop:false}).phase,1);
});
test('invalid inputs are bounded and exported contract is explicit',()=>{
 assert.equal(temporalSettings({duration:0,speed:Infinity}).duration,.1);
 assert.equal(temporalSettings({duration:NaN,speed:Infinity}).speed,1);
 const t=temporalContract(s);assert.equal(t.contract,'voxen-time/v1');
 assert.equal(t.autoplay,false);assert.equal(t.initialTime,0);
});
