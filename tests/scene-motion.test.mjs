import test from 'node:test';
import assert from 'node:assert/strict';
import {sampleMotion, sampleAnimation, advanceSceneLoop} from '../src/scene-motion.js';

const object = {position:[0,1,0], rotation:[0,0,0], keyframes:[
  {time:2, position:[4,1,0], rotation:[0,90,0], easing:'linear'},
  {time:4, position:[4,3,0], rotation:[0,180,0], easing:'hold'}
]};
test('scene motion interpolates, holds and clamps previous or final pose', () => {
  assert.deepEqual(sampleMotion(object, 1), {scale:[1,1,1],position:[2,1,0],rotation:[0,45,0]});
  assert.deepEqual(sampleMotion(object, 3), {scale:[1,1,1],position:[4,1,0],rotation:[0,90,0]});
  assert.deepEqual(sampleMotion(object, 4), {scale:[1,1,1],position:[4,3,0],rotation:[0,180,0]});
  assert.deepEqual(sampleMotion(object, 8), sampleMotion(object, 4));
  assert.deepEqual(sampleMotion(object, -1), {scale:[1,1,1],position:object.position,rotation:object.rotation});
});
test('ease interpolation and keyframes at zero', () => {
  const moved = {...object,keyframes:[{...object.keyframes[0],time:0}, {...object.keyframes[1],easing:'ease'}]};
  assert.deepEqual(sampleMotion(moved,0).position,[4,1,0]);
  assert.deepEqual(sampleMotion(moved,1).position,[4,1.3125,0]);
});
test('procedural animation is deterministic and separate from motion', () => {
  assert.deepEqual(sampleAnimation({type:'bounce',amplitude:.25,speed:1},.25).position,[0,.25,0]);
  assert.equal(sampleAnimation({type:'dance',amplitude:1,speed:1},.25).rotation[1],1);
  const flow = sampleAnimation({type:'flow',amplitude:.5,speed:1,direction:'z'},.25);
  assert.equal(flow.position[2],.5);
  assert.ok(flow.scale[2] > 1 && flow.scale[0] < 1);
  assert.deepEqual(sampleAnimation({type:'bounce',amplitude:1,speed:0},1).position,[0,0,0]);
  assert.deepEqual(sampleMotion(object,1).position,[2,1,0]);
});

test('scene playback wraps at the end and preserves overshoot across loops', () => {
  assert.deepEqual(advanceSceneLoop(2, .5, 10), {time:2.5,wrapped:false});
  assert.deepEqual(advanceSceneLoop(9.5, .5, 10), {time:0,wrapped:true});
  assert.deepEqual(advanceSceneLoop(9.5, 1, 10), {time:.5,wrapped:true});
  assert.deepEqual(advanceSceneLoop(9.5, 21, 10), {time:.5,wrapped:true});
});

test('scale interpolates per axis and older keyframes inherit object scale', () => {
  const scaled = {...object, scale:[1,2,3], keyframes:[{...object.keyframes[0],scale:[3,6,9]},object.keyframes[1]]};
  assert.deepEqual(sampleMotion(scaled,1).scale,[2,4,6]);
  assert.deepEqual(sampleMotion(scaled,3).scale,[3,6,9]);
  assert.deepEqual(sampleMotion(scaled,4).scale,[1,2,3]);
});
