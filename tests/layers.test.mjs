import test from 'node:test';
import assert from 'node:assert/strict';
import {composeLayers} from '../src/layers.js';
import {convertShader} from '../src/import-shader.js';

function layer(index) {
 const color=index?'texture(iChannel'+(index-1)+',p/iResolution.xy)':'vec4(1.)';
 const source=convertShader('float f(float x){return x;} void mainImage(out vec4 c,in vec2 p){c='+color+'*f(1.);}',index).code;
 return {source,opacity:100,blend:'normal'};
}

test('layers bake Shadertoy helpers and earlier channels into one material',()=>{
 const base=layer(0);
 assert.equal(composeLayers([base]),base.source);
 const combined=composeLayers([base,layer(1),{...layer(2),opacity:33,blend:'multiply'}]);
 assert.equal(combined.match(/vec4 material\(/g).length,1);
 assert.doesNotMatch(combined,/iChannel|\btexture\(/);
 assert.match(combined,/slLayer2_f/);
 assert.match(combined,/slSample1\(p/);
 assert.match(combined,/0\.33/);
 assert.match(combined,/a.rgb\*b.rgb/);
});
test('reject feedback, invalid opacity and a fourth layer',()=>{
 assert.throws(()=>composeLayers([layer(0),layer(2)]),/earlier/);
 assert.throws(()=>composeLayers([layer(0),{...layer(1),opacity:-1}]),/opacity/);
 assert.throws(()=>composeLayers(Array(4).fill(layer(0))),/three/);
});
