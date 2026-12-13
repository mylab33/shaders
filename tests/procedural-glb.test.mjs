import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {buildSceneGLB} from '../src/scene-glb.js';
import {describeMaterial,extensionName,restoreMaterials} from '../src/procedural-material.js';
import {newObject,newScene} from '../src/scene-project.js';
import {writeFile} from 'node:fs/promises';

const code='vec4 material(vec3 position, vec2 uv, float time){return vec4(mix(uPrimary,uSecondary,.5+.5*sin(uv.x*uScale+time)),1.0);}';
function makeMaterial() {
  const uniforms={};
  for(const name of ['uPrimary','uSecondary','uFaceTint']) uniforms[name]={value:new THREE.Color(.25,.5,.75)};
  for(const name of ['iTime','u_time','u_phase','uScale']) uniforms[name]={value:1};
  return new THREE.ShaderMaterial({uniforms});
}

test('GLB carries optional editable source, linear uniforms and glyph timing through import and re-export',async () => {
  globalThis.FileReader=class {async readAsArrayBuffer(blob){this.result=await blob.arrayBuffer();this.onloadend();}};
  const material=makeMaterial();
  describeMaterial(material,code,{speed:2,duration:8,phaseSpread:1,phaseMode:'Sequential'},1,2,'B');
  const object=newObject('model'), scene={...newScene(),objects:[object]};
  const entry={local:new THREE.Group()};
  entry.local.add(new THREE.Mesh(new THREE.BoxGeometry(),material));
  const entries=new Map([[object.id,entry]]);
  const encode=()=>buildSceneGLB(scene,entries);
  const glb=await encode();
  if(process.env.SHADERLAB_TEST_GLB) await writeFile(process.env.SHADERLAB_TEST_GLB,new Uint8Array(glb));
  const loader=new GLTFLoader();
  const result=await loader.parseAsync(glb,'');
  assert.deepEqual(result.parser.json.extensionsUsed,[extensionName]);
  assert.equal(result.parser.json.extensionsRequired,undefined);
  assert.equal(result.parser.json.images,undefined);
  const declaration=result.parser.json.materials[0].extensions[extensionName];
  assert.equal(declaration.source,code);
  assert.equal(declaration.offset,4);
  const edit=code.replace('uv.x','uv.y');
  const restored=restoreMaterials(result.scene,{0:edit},source=>assert.equal(source,edit),makeMaterial);
  assert.deepEqual(restored.sources,[code]);
  restored.animate(3);
  result.scene.traverse(node=>{
    if(!node.isMesh)return;
    assert.equal(node.material.uniforms.u_time.value,2);
    assert.equal(node.material.uniforms.u_phase.value,.25);
    assert.deepEqual(node.material.uniforms.uPrimary.value.toArray(),declaration.primary);
  });
  entry.local.clear().add(result.scene);
  const again=await loader.parseAsync(await encode(),'');
  assert.equal(again.parser.json.materials[0].extensions[extensionName].source,edit);
});
