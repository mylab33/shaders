import assert from 'node:assert/strict';
import test from 'node:test';
import JSZip from 'jszip';
import {makeManifest, NEUTRAL_MATERIAL} from '../src/format.js';
import {importMaterialArchive, importPackage, readFontFile, readMaterialFile} from '../src/package.js';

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

test('routes local materials by content and rejects incomplete ZIPs', async () => {
 const shader = new File([NEUTRAL_MATERIAL], 'shader.download', {type:'application/octet-stream'});
 assert.deepEqual(await readMaterialFile(shader), {source:NEUTRAL_MATERIAL, settings:{}});

 const zip = new JSZip();
 zip.file('manifest.json', JSON.stringify({format:'vxmat', version:1}));
 zip.file('materials/surface.glsl', NEUTRAL_MATERIAL);
 const bytes = await zip.generateAsync({type:'uint8array'});
 const material = await readMaterialFile(new File([bytes], 'material.download'));
 assert.equal(material.format, 'VXMAT');
 await assert.rejects(readMaterialFile(new File(['<html>Download failed</html>'], 'material.zip')), /VXA or VXMAT ZIP.*not a ZIP/);
 await assert.rejects(readMaterialFile(new File([bytes.subarray(0, 8)], 'material.vxmat')), /ZIP archive is incomplete/);
 await assert.rejects(importPackage(new File([bytes], 'material.zip')), /Export Full/);
});

test('selects the regular font from a local font ZIP', async () => {
 const zip = new JSZip();
 zip.file('Example-Italic.ttf', 'italic font');
 zip.file('static/Example-Regular.ttf', 'regular font');
 const bytes = await zip.generateAsync({type:'uint8array'});
 const font = await readFontFile(new File([bytes], 'font download'));
 assert.equal(font.name, 'Example-Regular.ttf');
 assert.equal(new TextDecoder().decode(font.bytes), 'regular font');
 await assert.rejects(readFontFile(new File(['<html>Download failed</html>'], 'font.zip')), /not a ZIP/);

 zip.file('static/Example-Regular.ttf', new Uint8Array(16 * 1024 * 1024 + 1));
 const oversized = await zip.generateAsync({type:'uint8array', compression:'DEFLATE'});
 await assert.rejects(readFontFile(new File([oversized], 'oversized.zip')), /limited to 16 MB/);
});
