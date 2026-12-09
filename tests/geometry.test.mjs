
import test from 'node:test';
import assert from 'node:assert/strict';
import opentype from 'opentype.js';
import JSZip from 'jszip';
import {buildGeometry,glyphShapes} from '../src/geometry.js';
import {makeManifest,NEUTRAL_MATERIAL} from '../src/format.js';
import {glbForGeometry,importPackage} from '../src/package.js';

function fixtureFont() {
 const square=new opentype.Path();
 square.moveTo(0,0);square.lineTo(500,0);square.lineTo(500,700);
 square.lineTo(0,700);square.close();
 const capitalF=new opentype.Path();
 capitalF.moveTo(0,0);
 for(const [x,y] of [[100,0],[100,300],[330,300],[330,400],[100,400],[100,600],[500,600],[500,700],[0,700]]) {
   capitalF.lineTo(x,y);
 }
 capitalF.close();
 const empty=new opentype.Path();
 return new opentype.Font({familyName:'Test',styleName:'Regular',unitsPerEm:1000,
   ascender:800,descender:-200,glyphs:[
    new opentype.Glyph({name:'.notdef',advanceWidth:600,path:empty}),
    new opentype.Glyph({name:'A',unicode:65,advanceWidth:600,path:square}),
    new opentype.Glyph({name:'F',unicode:70,advanceWidth:600,path:capitalF})
   ]});
}
const settings={extrusion:'Flat',depth:.25,bevel:.03,radius:.03,segments:8,twist:90,
 front:'#ffffff',back:'#cccccc',side:'#aaaaaa'};
test('contours become deterministic geometry with triangles',()=>{
 const font=fixtureFont(),a=buildGeometry(font,'A',settings),b=buildGeometry(font,'A',settings);
 assert.equal(glyphShapes(font,'A').shapes.length,1);
 assert.ok(a.getAttribute('position').count>=3);
 assert.deepEqual(Array.from(a.getAttribute('position').array),Array.from(b.getAttribute('position').array));
 a.dispose();b.dispose();
});
test('six geometry modes produce finite real triangles',()=>{
 const font=fixtureFont();
 for(const extrusion of ['Flat','Linear','Bevel','Inflated','Twist','Outline']){
  const geo=buildGeometry(font,'A',{...settings,extrusion});
  const p=geo.getAttribute('position');
  assert.ok(p.count>=3,extrusion);
  for(const n of p.array)assert.ok(Number.isFinite(n),extrusion);
  if(extrusion!=='Flat'){
    geo.computeBoundingBox();assert.ok(geo.boundingBox.max.z>geo.boundingBox.min.z,extrusion);
  }
  geo.dispose();
 }
});
function assertUprightF(geometry,label) {
 const positions=geometry.getAttribute('position');
 let armVertices=0;
 for(let i=0;i<positions.count;i++){
   if(positions.getX(i)>.15){
     armVertices++;
     assert.ok(positions.getY(i)>0,label+' places the long arm above the center');
   }
 }
 assert.ok(armVertices>0,label+' has a long arm on the right');
}
test('asymmetric glyphs are upright in every extrusion mode',()=>{
 for(const extrusion of ['Flat','Linear','Bevel','Inflated','Twist','Outline']){
   const geo=buildGeometry(fixtureFont(),'F',{...settings,extrusion,twist:0});
   assertUprightF(geo,extrusion);
   geo.dispose();
 }
});
test('GLB export has a valid glTF binary header',async()=>{
 if(!globalThis.FileReader){
  globalThis.FileReader=class {
   readAsArrayBuffer(blob){blob.arrayBuffer().then(value=>{this.result=value;this.onloadend?.();});}
   readAsDataURL(blob){blob.arrayBuffer().then(value=>{
     this.result='data:'+blob.type+';base64,'+Buffer.from(value).toString('base64');this.onloadend?.();
   });}
  };
 }
 const geo=buildGeometry(fixtureFont(),'A',{...settings,extrusion:'Linear'});
 const glb=await glbForGeometry(geo,'A',settings);
 assert.equal(new DataView(glb).getUint32(0,true),0x46546c67);
 assert.ok(glb.byteLength>100);
 geo.dispose();
});
test('package import reads validated material and embedded font',async()=>{
 const zip=new JSZip(),manifest=makeManifest(['F'],settings,'font.woff','fonts/source.woff');
 zip.file('manifest.json',JSON.stringify(manifest));
 zip.file('materials/surface.glsl',NEUTRAL_MATERIAL);
 zip.file('materials/parameters.json',JSON.stringify({speed:1}));
 zip.file('fonts/source.woff',new Uint8Array([1,2,3]));
 const geometry=buildGeometry(fixtureFont(),'F',settings);
 zip.file('glyphs/U0046.glb',await glbForGeometry(geometry,'F',settings));
 geometry.dispose();
 const parsed=await importPackage(await zip.generateAsync({type:'uint8array'}));
 assert.equal(parsed.manifest.glyphs.length,1);
 assert.equal(parsed.source,NEUTRAL_MATERIAL);
 const importedGeometry=await parsed.readGeometry('F');
 assertUprightF(importedGeometry,'Exported GLB');
 importedGeometry.dispose();
 assert.deepEqual([...new Uint8Array(parsed.font)],[1,2,3]);
});
