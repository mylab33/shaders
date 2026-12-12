import test from 'node:test';
import assert from 'node:assert/strict';
import {createSceneViewMode} from '../src/scene-editor.js';

test('fullscreen forces passenger mode and restores editor mode on exit',()=>{
  const changes=[];
  const view=createSceneViewMode(value=>changes.push(value));
  view.setFullscreen(true);
  assert.equal(view.isPassenger(),true);
  view.setFullscreen(true);
  view.setFullscreen(false);
  assert.equal(view.isPassenger(),false);
  assert.deepEqual(changes,[true,false]);
});

test('fullscreen preserves an already selected passenger mode without resetting the camera',()=>{
  const changes=[];
  const view=createSceneViewMode(value=>changes.push(value));
  view.setManual(true);
  view.setFullscreen(true);
  view.setFullscreen(false);
  assert.equal(view.isPassenger(),true);
  assert.deepEqual(changes,[true]);
  view.setManual(false);
  assert.deepEqual(changes,[true,false]);
});
