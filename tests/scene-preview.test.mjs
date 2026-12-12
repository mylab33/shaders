import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {fitTextToDimensions, createScenePreview} from '../src/scene-preview.js';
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
