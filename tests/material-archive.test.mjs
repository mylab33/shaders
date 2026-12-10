import assert from 'node:assert/strict';
import test from 'node:test';
import JSZip from 'jszip';
import {makeManifest, NEUTRAL_MATERIAL} from '../src/format.js';
import {importMaterialArchive} from '../src/package.js';

test('extracts the material and playback settings from a ShaderLab alphabet ZIP', async () => {
 const zip=new JSZip();
 const manifest=makeManifest(['A'],{baseColor:'#000000',seamless:true},'Test');
 zip.file('manifest.json',JSON.stringify(manifest));
 zip.file('materials/surface.glsl',NEUTRAL_MATERIAL);
 zip.file('materials/parameters.json',JSON.stringify({
   style:'Neon',palette:'Cool',uniforms:{uPrimary:'#123456',uScale:4},
   faceColors:{front:'#abcdef',back:'#123abc',side:'#345678'},
   temporal:{duration:11,loop:false,phaseMode:'Sequential'}
 }));
 const {source,settings,format}=await importMaterialArchive(await zip.generateAsync({type:'uint8array'}));
 assert.equal(source,NEUTRAL_MATERIAL);
 assert.equal(format,'VXA');
 assert.deepEqual(
   [settings.baseColor,settings.scale,settings.front,settings.back,settings.side,settings.duration,settings.loop,settings.phaseMode,settings.seamless],
   ['#123456',4,'#abcdef','#123abc','#345678',11,false,'Sequential',true]
 );
});

test('accepts legacy VXMAT and reports invalid archive contents', async () => {
 const zip=new JSZip();
 zip.file('manifest.json',JSON.stringify({format:'vxmat',version:1}));
 zip.file('materials/surface.glsl',NEUTRAL_MATERIAL);
 zip.file('materials/parameters.json',JSON.stringify({baseColor:'#ff00ff',scale:5}));
 const archive=()=>zip.generateAsync({type:'uint8array'});
 assert.deepEqual(await importMaterialArchive(await archive()),{
   format:'VXMAT',source:NEUTRAL_MATERIAL,settings:{baseColor:'#ff00ff',scale:5}
 });
 zip.remove('materials/surface.glsl');
 await assert.rejects(importMaterialArchive(await archive()),/Missing GLSL source/);
 zip.file('manifest.json',JSON.stringify({format:'unknown',version:1}));
 await assert.rejects(importMaterialArchive(await archive()),/VXA v1 or VXMAT v1/);
});
