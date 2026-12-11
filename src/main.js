import {temporalSettings,advanceTime,temporalSample,temporalContract} from './temporal.js';
import {convertShader} from './import-shader.js';

import * as THREE from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {DEFAULT_SETTINGS,NEUTRAL_MATERIAL,characters,glyphId} from './format.js?v=profiles1';
import {FONT_OPTIONS,loadFont,parseFont,buildGeometry} from './geometry.js?v=profiles1';
import {exportPackage,importMaterialArchive} from './package.js?v=profiles1';
import {initAI} from './ai.js?v=photo2';
import {initPhotoEditor,isPhotoFile} from './photo-editor.js?v=photo2';
import {outlineFont} from './photo-glyphs.js?v=photo2';

const $=id=>document.getElementById(id);
const status=$('status'),source=$('source'),sourceRefine=$('source-refine');
const errors=$('errors'),errorsRefine=$('errors-refine');
let creationMode='texture',textureGeometry=null;
let settings={...DEFAULT_SETTINGS},glyphs=characters(),selected='A';
let photoOutlines=null,photoDraft=null;
let fontData=null,geometryCache=new Map(),loadedPackage=null,fontRequest=0;
let activeSource=NEUTRAL_MATERIAL,activeMaterials=[],mesh=null,step=0,playing=false,clock=0,previous=performance.now();
source.value=NEUTRAL_MATERIAL;sourceRefine.value=source.value;

function announce(message,isError=false){
 status.textContent=message;status.style.color=isError?'#ffa5af':'#aaf3d7';
}
function showStep(index){
 const flow=[1,3,0,2,4];step=flow.includes(index)?index:1;
 document.querySelectorAll('[data-panel]').forEach(p=>p.hidden=Number(p.dataset.panel)!==step);
 document.querySelectorAll('[data-step]').forEach(b=>b.setAttribute('aria-current',Number(b.dataset.step)===step?'step':'false'));
 $('prev-step').disabled=step===1;$('next-step').disabled=step===4;
 const mode=[1,3].includes(step)?'texture':'alphabet';
 if(mode!==creationMode||!mesh){creationMode=mode;if(mode==='texture')renderTexture();else{textureGeometry?.dispose();textureGeometry=null;renderSelected();}}
 $('glyph-grid').hidden=mode==='texture';document.querySelector('.grid-title').hidden=mode==='texture';
}
document.querySelectorAll('[data-step]').forEach(b=>b.onclick=()=>showStep(Number(b.dataset.step)));
$('prev-step').onclick=()=>showStep(({3:1,0:3,2:0,4:2})[step]??1);
$('next-step').onclick=()=>showStep(({1:3,3:0,0:2,2:4})[step]??4);

const canvas=$('canvas');
const renderer=new THREE.WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:'high-performance'});
renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,2));
renderer.outputColorSpace=THREE.SRGBColorSpace;
const scene=new THREE.Scene();scene.background=new THREE.Color('#111827');
const camera=new THREE.PerspectiveCamera(45,1,.01,100);
camera.position.set(0,0,2.5);
const orbit=new OrbitControls(camera,renderer.domElement);
orbit.enableDamping=true;orbit.minDistance=.5;orbit.maxDistance=9;
scene.add(new THREE.AmbientLight(0xffffff,.7));
const light=new THREE.DirectionalLight(0xffffff,1.5);light.position.set(2,3,4);scene.add(light);

const VERTEX='out vec2 vUv; out vec3 vPosition; out vec3 vNormal; void main(){vNormal=normalize(normalMatrix*normal);vUv=uv;vPosition=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}';
function fragment(code){
 return 'precision highp float;\n'+
 'in vec2 vUv;\nin vec3 vPosition;\nin vec3 vNormal;\nuniform float uAmbient;\nuniform float uLighting;\nuniform float iTime;\n'+
 'uniform float u_time;\nuniform float u_phase;\n'+
 'uniform vec3 uPrimary;\nuniform vec3 uSecondary;\nuniform float uScale;\n'+
 'uniform vec3 uFaceTint;\nout vec4 outColor;\n'+code+
 '\nvoid main(){vec4 c=material(vPosition,vUv,u_time);vec3 n=normalize(vNormal)*(gl_FrontFacing?1.0:-1.0);float l=uAmbient+0.32*max(dot(n,normalize(vec3(0.5,0.8,1.0))),0.0)+0.18*max(dot(n,normalize(vec3(-0.8,0.2,0.5))),0.0);outColor=vec4(c.rgb*mix(1.0,l,uLighting),c.a);}\n';
}
const testGL=document.createElement('canvas').getContext('webgl2');
function checkShader(code){
 if(!testGL)throw Error('WebGL2 unavailable.');
 if(!/\bvec4\s+material\s*\(/.test(code))throw Error('Missing vec4 material(vec3, vec2, float).');
 if(/#version|\bvoid\s+main\s*\(/.test(code))throw Error('Source must define material() only, without main or #version.');
 const gl=testGL,shaders=[];
 try{
   for(const [type,body] of [[gl.VERTEX_SHADER,
     '#version 300 es\nin vec3 position;out vec2 vUv;out vec3 vPosition;out vec3 vNormal;void main(){vNormal=vec3(0,0,1);vUv=position.xy;vPosition=position;gl_Position=vec4(position,1.0);}'],
     [gl.FRAGMENT_SHADER,'#version 300 es\n'+fragment(code)]]){
       const shader=gl.createShader(type);shaders.push(shader);gl.shaderSource(shader,body);gl.compileShader(shader);
       if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader)||'GLSL compilation failed.');
   }
   const program=gl.createProgram();try{
     shaders.forEach(s=>gl.attachShader(program,s));gl.linkProgram(program);
     if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program)||'GLSL linking failed.');
   }finally{gl.deleteProgram(program);}
 }finally{shaders.forEach(s=>gl.deleteShader(s));}
}
function updateUniforms(){
 for(let i=0;i<activeMaterials.length;i++){
   const u=activeMaterials[i].uniforms;
   u.uPrimary.value.set(settings.baseColor);u.uSecondary.value.set(settings.side);
   u.uScale.value=Number(settings.scale);u.uFaceTint.value.set([settings.front,settings.back,settings.side][i]);
   const sample=temporalSample(clock,settings,creationMode==='texture'?0:Math.max(0,glyphs.indexOf(selected)),glyphs.length,selected.codePointAt(0));
   u.iTime.value=sample.time;u.u_time.value=sample.time;u.u_phase.value=sample.phase;
 }
}
function makeMaterials(code){
 return [0,1,2].map((index)=>new THREE.ShaderMaterial({
  glslVersion:THREE.GLSL3,vertexShader:VERTEX,fragmentShader:fragment(code),
  transparent:true,side:THREE.DoubleSide,
  uniforms:{
   uAmbient:{value:Number($('ambient').value)},uLighting:{value:$('lighting').checked?1:0},iTime:{value:0},u_time:{value:0},u_phase:{value:0},uScale:{value:Number(settings.scale)},
   uPrimary:{value:new THREE.Color(settings.baseColor)},uSecondary:{value:new THREE.Color(settings.side)},
   uFaceTint:{value:new THREE.Color([settings.front,settings.back,settings.side][index])}
  }
 }));
}
function compile(){
 try{
   checkShader(source.value);
   const materials=makeMaterials(source.value),old=activeMaterials;
   activeMaterials=materials;activeSource=source.value;updateUniforms();
   if(mesh)mesh.material=creationMode==='texture'?materials[0]:materials;
   old.forEach(m=>m.dispose());
   errors.textContent='';errorsRefine.textContent='';
   sourceRefine.value=source.value;
   announce('GLSL compiled ✓');
   return true;
 }catch(e){
   errors.textContent=String(e.message);errorsRefine.textContent=String(e.message);
   announce('Invalid GLSL — previous shader retained',true);
   return false;
 }
}
let compileTimer;
source.addEventListener('input',()=>{
 sourceRefine.value=source.value;clearTimeout(compileTimer);compileTimer=setTimeout(compile,300);
});
sourceRefine.addEventListener('input',()=>{
 source.value=sourceRefine.value;clearTimeout(compileTimer);compileTimer=setTimeout(compile,300);
});
for(const editor of [source,sourceRefine])editor.addEventListener('keydown',e=>{
 if(e.key!=='Tab')return;e.preventDefault();
 editor.setRangeText('  ',editor.selectionStart,editor.selectionEnd,'end');
 editor.dispatchEvent(new Event('input'));
});
compile();

const profileControls=[...document.querySelectorAll('[data-profile]')];
function readControls(){
 for(const input of profileControls){
  if(Number.isFinite(input.valueAsNumber))settings[input.dataset.profile]=input.valueAsNumber;
 }
 settings={
  ...settings,baseColor:$('base-color').value,extras:$('extra-accents').checked,punctuation:$('extra-punctuation').checked,
  weight:$('font-weight').value,italic:$('font-italic').checked,
  palette:$('palette').value,style:$('texture-style').value,
  scale:Number($('texture-scale').value),animation:$('animation').value,
  speed:Number($('speed').value),duration:Number($('duration').value),loop:$('loop').checked,
  phaseMode:$('phase-mode').value,phaseSpread:Number($('phase-spread').value),extrusion:$('extrusion').value,
  depth:Number($('depth').value),bevel:Number($('bevel').value),
  radius:Number($('radius').value),segments:Number($('segments').value),
  twist:Number($('twist').value),front:$('front').value,back:$('back').value,side:$('side').value
 };
}
function writeControls(){
 for(const [id,value] of [['base-color',settings.baseColor],['extra-accents',settings.extras],['extra-punctuation',settings.punctuation],
 ['font-weight',settings.weight],['font-italic',settings.italic],['palette',settings.palette],
 ['texture-style',settings.style],['texture-scale',settings.scale],['animation',settings.animation],
 ['duration',settings.duration],['loop',settings.loop],['phase-mode',settings.phaseMode],
 ['phase-spread',settings.phaseSpread],['speed',settings.speed],['extrusion',settings.extrusion],['depth',settings.depth],
 ['bevel',settings.bevel],['radius',settings.radius],['segments',settings.segments],
 ['twist',settings.twist],['front',settings.front],['back',settings.back],['side',settings.side]]){
  const element=$(id);if(element.type==='checkbox')element.checked=Boolean(value);else element.value=value;
 }
 for(const input of profileControls)input.value=settings[input.dataset.profile];
 $('texture-scale-value').textContent=Number(settings.scale).toFixed(1);
 $('speed-value').textContent=Number(settings.speed).toFixed(1)+'×';
 updateParameters();syncTimeline();
}
function updateParameters(){
 const mode=$('extrusion').value;
 for(const label of document.querySelectorAll('[data-modes]'))label.hidden=label.dataset.modes!==mode;
 for(const label of document.querySelectorAll('[data-for]')){
   const key=label.dataset.for;
   label.hidden=(key==='depth'&&mode==='Flat')||(key==='bevel'&&mode!=='Bevel')||
     (key==='radius'&&!['Outline','Inflated'].includes(mode))||
     (key==='twist'&&mode!=='Twist')||
     (key==='segments'&&mode==='Flat');
 }
}
function clearCache(){
 if(mesh){scene.remove(mesh);mesh=null;}
 for(const geometry of geometryCache.values())geometry.dispose();
 geometryCache.clear();
}
function geometryFor(character){
 if(geometryCache.has(character))return geometryCache.get(character);
 if(!fontData)throw Error('Font not loaded');
 const geo=buildGeometry(fontData.font,character,settings);
 geometryCache.set(character,geo);return geo;
}
async function renderSelected(){
 try{
  if(creationMode==='texture'){renderTexture();return;}
  updateGlyphSelection();
  if(photoOutlines&&!Object.hasOwn(photoOutlines,selected)){
   if(mesh)scene.remove(mesh);
   mesh=null;
   $('selected-title').textContent=selected+' · Missing outline';
   announce('Capture or generate '+selected+' in Alphabet.');
   return;
  }
  const geometry=geometryFor(selected),next=new THREE.Mesh(geometry,activeMaterials);
  if(mesh)scene.remove(mesh);
  mesh=next;scene.add(next);updateUniforms();
  $('selected-title').textContent=selected+' · '+glyphId(selected);
  announce('Ready · '+glyphs.length+' characters');
 }catch(e){announce(String(e.message),true);}
}
function updateGlyphSelection(){
 document.querySelectorAll('#glyph-grid button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.char===selected)));
 photoEditor.syncControls();
}
function renderGrid(){
 const container=$('glyph-grid');container.replaceChildren();
 $('glyph-count').textContent=glyphs.length+' glyphs';$('grid-count').textContent=String(glyphs.length);
 for(const char of glyphs){
  const button=document.createElement('button');button.type='button';button.dataset.char=char;
  button.textContent=char;button.title=glyphId(char);button.setAttribute('aria-pressed',String(char===selected));
  if(photoOutlines){
   const origin=photoOutlines[char]?.source||'missing';
   button.dataset.origin=origin;
   const label=origin==='captured'?'From photo':origin==='generated'?'Generated':'Missing outline';
   button.title=glyphId(char)+' · '+label;
   button.setAttribute('aria-label',char+' · '+label);
  }
  button.style.fontFamily='ShaderLabActive, sans-serif';
  button.onclick=()=>{selected=char;renderSelected();};container.append(button);
 }
}
function rebuildAlphabet(){
 readControls();
 glyphs=characters(settings.extras,settings.punctuation,$('custom-chars').value+Object.keys(photoOutlines||{}).join('')).slice(0,512);
 if(!glyphs.includes(selected))selected='A';
 clearCache();renderGrid();renderSelected();photoEditor.syncControls();
}
let fontFace;
async function installGridFont(data){
 try{
   const face=new FontFace('ShaderLabActive',data.bytes.slice(0));
   await face.load();
   if(fontData!==data)return;
   if(fontFace)document.fonts.delete(fontFace);
   document.fonts.add(face);fontFace=face;
 }catch(e){console.warn('FontFace preview fallback',e);}
}
function setPhotoFont(outlines, character){
 const data=outlineFont(outlines);
 data.bytes=data.font.toArrayBuffer();
 ++fontRequest;
 photoOutlines=photoDraft=outlines;loadedPackage=null;fontData=data;
 settings.family=data.name;fontSelector.value='__photo__';
 if(character)selected=character;
 updateFontControls();
 rebuildAlphabet();
 installGridFont(data);
 scheduleSave();
}
function updateFontControls(){
 $('font-weight').disabled=$('font-italic').disabled=Boolean(photoOutlines);
 const option=fontSelector.querySelector('[value=__photo__]');
 option.hidden=!photoDraft;
}
function clearPhotoFont(){
 if(!photoOutlines)return;
 photoOutlines=null;
 photoEditor.restore(photoDraft,false);
 updateFontControls();rebuildAlphabet();
}
async function chooseFont(url){
 const ticket=++fontRequest;announce('Loading font…');
 try{
  const data=await loadFont(url);if(ticket!==fontRequest)return;
  fontData=data;loadedPackage=null;clearPhotoFont();
  await installGridFont(data);if(ticket!==fontRequest)return;
  settings.family=data.name;clearCache();renderSelected();scheduleSave();
 }catch(e){announce('Font unavailable : '+e.message,true);}
}
const fontSelector=$('font-family');
for(const [label,url] of FONT_OPTIONS)fontSelector.add(new Option(label,url));
fontSelector.add(new Option('Imported font','__import__'));
fontSelector.add(new Option('Street Lettering','__photo__'));
fontSelector.querySelector('[value=__photo__]').hidden=true;
fontSelector.onchange=()=>{
 if(photoEditor.isGenerating()){fontSelector.value='__photo__';return;}
 if(fontSelector.value==='__photo__'&&photoDraft){
  photoEditor.restore(photoDraft);
  setPhotoFont(photoDraft,Object.keys(photoDraft)[0]);
 }else if(!fontSelector.value.startsWith('__'))chooseFont(fontSelector.value);
};
$('font-upload').onchange=async e=>{
 const file=e.target.files?.[0];
 e.target.value='';
 if(!file||photoEditor.isGenerating())return;
 if(isPhotoFile(file)){
  ++fontRequest;
  await photoEditor.importImage(file);
  return;
 }
 try{
  if(file.size>16*1024*1024)throw Error('Font limited to 16 MB');
  const ticket=++fontRequest;
  const bytes=await file.arrayBuffer();
  if(ticket!==fontRequest||photoEditor.isGenerating())return;
  const data=parseFont(bytes,file.name);
  fontData=data;settings.family=data.name;fontSelector.value='__import__';loadedPackage=null;clearPhotoFont();
  await installGridFont(data);if(ticket!==fontRequest)return;clearCache();renderSelected();scheduleSave();
 }catch(error){announce(error.message,true);}
};
$('font-weight').onchange=()=>{
 const isInter=fontSelector.value.includes('/inter'),prefix=isInter?'Inter':'Roboto';
 const bold=$('font-weight').value==='700',italic=$('font-italic').checked;
 const found=FONT_OPTIONS.find(o=>o[0].startsWith(prefix)&&o[0].includes(italic?'Italic':bold?'Bold':'Regular'));
 if(found){fontSelector.value=found[1];chooseFont(found[1]);}
 readControls();
};
$('font-italic').onchange=()=>{$('font-weight').onchange();};
for(const id of ['extra-accents','extra-punctuation','custom-chars'])$(id).addEventListener('change',rebuildAlphabet);
for(const id of ['extrusion','depth','bevel','radius','segments','twist',...profileControls.map(input=>input.id)]){
 $(id).addEventListener('change',()=>{
  readControls();updateParameters();clearCache();renderSelected();
 });
}
for(const id of ['base-color','palette','texture-style','texture-scale','animation','speed','duration','loop','phase-mode','phase-spread','front','back','side']){
 $(id).addEventListener('input',()=>{
   readControls();$('texture-scale-value').textContent=Number(settings.scale).toFixed(1);
   $('speed-value').textContent=Number(settings.speed).toFixed(1)+'×';
   settings={...settings,...temporalSettings(settings)};
   clock=Math.min(clock,settings.duration);
   if(settings.animation==='None')playing=false;
   syncTimeline();updateUniforms();
 });
}
function syncTimeline(){
 $('timeline').max=String(settings.duration);$('timeline').value=String(clock);
 $('time-value').textContent=clock.toFixed(2)+' / '+Number(settings.duration).toFixed(2)+' s';
 $('pause').textContent=playing?'Pause':'Play';$('pause').disabled=settings.animation==='None';
}
$('pause').onclick=()=>{
 if(settings.animation==='None')return;
 if(!settings.loop&&clock>=settings.duration)clock=0;
 previous=performance.now();playing=!playing;syncTimeline();
};
$('timeline').oninput=()=>{
 playing=false;clock=Number($('timeline').value);updateUniforms();syncTimeline();
};
$('reset-time').onclick=()=>{clock=0;previous=performance.now();updateUniforms();syncTimeline();};
document.addEventListener('visibilitychange',()=>{previous=performance.now();});
const preview=$('preview'),fullscreenButton=$('preview-fullscreen');
let expandedPreview=false;
function syncFullscreen(){
 const fullscreen=expandedPreview||document.fullscreenElement===preview;
 fullscreenButton.textContent=fullscreen?'Exit fullscreen':'Fullscreen';
 fullscreenButton.setAttribute('aria-pressed',String(fullscreen));
}
function setExpandedPreview(expanded){
 expandedPreview=expanded;
 document.body.classList.toggle('preview-expanded',expanded);
 document.querySelector('header').inert=expanded;
 document.querySelector('.editor').inert=expanded;
 syncFullscreen();
}
fullscreenButton.onclick=async()=>{
 if(expandedPreview){setExpandedPreview(false);return;}
 if(document.fullscreenElement===preview){await document.exitFullscreen();return;}
 if(document.fullscreenEnabled&&preview.requestFullscreen){
  try{await preview.requestFullscreen();return;}catch{}
 }
 setExpandedPreview(true);
};
document.addEventListener('fullscreenchange',syncFullscreen);
document.addEventListener('keydown',event=>{
 if(event.key==='Escape'&&expandedPreview){
  setExpandedPreview(false);
  fullscreenButton.focus();
 }
});
function frame(now){
 const dt=document.hidden?0:Math.max(0,(now-previous)/1000);previous=now;
 if(playing&&settings.animation!=='None'){
  clock=advanceTime(clock,dt,settings);
  if(!settings.loop&&clock>=settings.duration)playing=false;
  syncTimeline();updateUniforms();
 }
 const width=Math.max(2,Math.floor(canvas.clientWidth)),height=Math.max(2,Math.floor(canvas.clientHeight));
 const pixelRatio=Math.min(window.devicePixelRatio||1,2);
 if(renderer.domElement.width!==Math.round(width*pixelRatio)||renderer.domElement.height!==Math.round(height*pixelRatio)){
  renderer.setSize(width,height,false);camera.aspect=width/height;camera.updateProjectionMatrix();
 }
 orbit.update();renderer.render(scene,camera);requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
const shaderHistory=[];
const undo=$('undo-refine');
function rememberShader(code){if(code!==activeSource){try{checkShader(code);shaderHistory.push(code);if(shaderHistory.length>50)shaderHistory.shift();undo.disabled=false;}catch{}}}
undo.onclick=()=>{if(!shaderHistory.length||document.querySelector('[aria-busy=true]'))return;source.value=shaderHistory.pop();compile();undo.disabled=!shaderHistory.length;};
const ai=initAI({source,errors,compile,onBeforeChange:rememberShader,configuration:()=>({...settings,temporal:temporalContract(settings),mode:creationMode,seamless:$('seamless').checked,previewShape:$('texture-shape').value,
 fontName:fontData?.name,characters:glyphs.length,referenceUsed:Boolean($('reference-preview').src)}),
 onSuccess:()=>{sourceRefine.value=source.value;showStep(3);scheduleSave();}});
const photoEditor=initPhotoEditor({targets:()=>glyphs,selected:()=>selected,onChange:setPhotoFont,ai,
 useMaterialReference:url=>{ai.useReference(url,'Lettering photo · sent during material generation.');showStep(1);scheduleSave();}});
async function doExport(){
 const button=$('export-all'),progress=$('export-status');button.disabled=true;
 try{
 if(!fontData)throw Error('Load a font first');
 if(photoEditor.isGenerating())throw Error('Wait for glyph generation to finish.');
 const total=glyphs.length;
 if(photoOutlines){
  const missing=glyphs.filter(character=>!Object.hasOwn(photoOutlines,character)).length;
  if(missing)throw Error(missing+' glyphs are missing. Complete the Alphabet before exporting.');
 }
 if(source.value!==activeSource||errors.textContent)throw Error('Fix GLSL before exporting.');
 readControls();const snapshot={...settings,seamless:$('seamless').checked};
 const exportFont=fontData;
 const exportGeometry=character=>buildGeometry(exportFont.font,character,snapshot);
 await exportPackage({glyphs:[...glyphs],geometryFor:exportGeometry,disposeGeometry:true,settings:snapshot,fontData:exportFont,source:activeSource,full:true,onProgress:(done,total)=>{button.textContent='Exporting… '+done+'/'+total;}});
 progress.textContent='Full package exported · '+total+' glyphs.';
 }catch(e){progress.textContent='Export error: '+e.message;}finally{button.disabled=false;button.textContent='Export Full (ZIP)';}
}
$('export-all').onclick=doExport;
let deferredInstall=null;
window.addEventListener('beforeinstallprompt',e=>{
 e.preventDefault();deferredInstall=e;$('install-app').hidden=false;
});
$('install-app').onclick=async()=>{if(!deferredInstall)return;await deferredInstall.prompt();deferredInstall=null;$('install-app').hidden=true;};
if('serviceWorker' in navigator)navigator.serviceWorker.register('./sw.js').catch(console.warn);

function renderTexture(){
 if(mesh)scene.remove(mesh);
 textureGeometry?.dispose();
 const shape=$('texture-shape').value;
 textureGeometry=shape==='Sphere'?new THREE.SphereGeometry(.65,48,32):shape==='Cube'?new THREE.BoxGeometry(1,1,1):shape==='Cylinder'?new THREE.CylinderGeometry(.5,.5,1.2,48):new THREE.PlaneGeometry(1.4,1.4);
 mesh=new THREE.Mesh(textureGeometry,activeMaterials[0]);scene.add(mesh);updateUniforms();
 $('selected-title').textContent='Texture · '+shape;
}

$('texture-shape').onchange=renderTexture;
let materialImportRequest=0;
$('material-file').onchange=async e=>{
 const file=e.target.files[0];if(!file)return;
 e.target.value='';
 const request=++materialImportRequest,session=sessionId;
 const isCurrent=()=>request===materialImportRequest&&session===sessionId&&!restoring;
 const status=$('import-status');status.textContent='Reading '+file.name+'…';
 try{
  const isSource=/\.(glsl|frag|fs|txt)$/i.test(file.name);
  if(isSource&&file.size>2*1024*1024)throw Error('GLSL source limited to 2 MB.');
  const material=isSource?{source:await file.text(),settings:{}}:await importMaterialArchive(await file.arrayBuffer());
  if(!isCurrent())return;
  const converted=convertShader(material.source);checkShader(converted.code);
  const params=material.settings;
  for(const key of ['baseColor','palette','style','scale','animation','speed','duration','loop','phaseMode','phaseSpread','front','back','side']){
   if(typeof params[key]===typeof settings[key])settings[key]=params[key];
  }
  $('seamless').checked=params.seamless===true;
  settings={...settings,...temporalSettings(settings)};clock=0;playing=false;
  const old=activeSource;
  writeControls();source.value=converted.code;compile();rememberShader(old);updateUniforms();showStep(3);scheduleSave();
  status.textContent=(material.format||converted.format)+' material imported.';
  announce(status.textContent);
 }catch(error){
  if(isCurrent()){status.textContent=error.message;announce(error.message,true);}
 }
};
$('import-paste').onclick=async()=>{
 ++materialImportRequest;
 try{const result=convertShader($('external-source').value);checkShader(result.code);const old=activeSource;source.value=result.code;compile();rememberShader(old);showStep(3);scheduleSave();$('import-status').textContent=result.format+' imported successfully.';}
 catch(e){$('import-status').textContent=e.message;}
};
for(const id of ['lighting','ambient'])$(id).oninput=()=>{for(const mat of activeMaterials){mat.uniforms.uAmbient.value=Number($('ambient').value);mat.uniforms.uLighting.value=$('lighting').checked?1:0;}};


$('texture-options').hidden=false;$('texture-editor').hidden=false;
$('export-heading').textContent='Export Full';
$('export-description').textContent='Complete ZIP: all glyph GLBs, shared GLSL material, parameters, source font and manifest.';
const dbPromise=new Promise((resolve,reject)=>{const r=indexedDB.open('shaderlab-sessions',1);r.onupgradeneeded=()=>r.result.createObjectStore('sessions',{keyPath:'id'});r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});
let sessionId=crypto.randomUUID(),restoring=false,saving=false,saveAgain=false,saveTimer;
const sessionFields=['custom-chars','texture-shape','seamless','ai-prompt','refine-prompt','lighting','ambient','ai-effort','photo-direction'];
function dbOp(mode,fn){return dbPromise.then(db=>new Promise((resolve,reject)=>{const tx=db.transaction('sessions',mode),r=fn(tx.objectStore('sessions'));tx.oncomplete=()=>resolve(r.result);tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error); }));}
async function refreshSessions(){
 const rows=await dbOp('readonly',s=>s.getAll());rows.sort((a,b)=>b.updated-a.updated);
 const list=$('sessions');list.replaceChildren(new Option('Saved sessions',''));
 for(const r of rows)list.add(new Option(r.name+' · '+new Date(r.updated).toLocaleString(),r.id));
 list.value=sessionId;
}
function snapshot(){
 readControls();return {id:sessionId,name:$('session-name').value.trim()||'Untitled session',updated:Date.now(),settings:{...settings},source:activeSource,history:[...shaderHistory],glyphs:[...glyphs],selected,step,photoDraft,photoActive:Boolean(photoOutlines),font:fontData&&!photoOutlines?{bytes:fontData.bytes,name:fontData.name}:null,fields:Object.fromEntries(sessionFields.map(id=>[id,$(id).type==='checkbox'?$(id).checked:$(id).value]))};
}
async function saveSession(){
 if(restoring)return;if(saving){saveAgain=true;return;}
 saving=true;try{await dbOp('readwrite',s=>s.put(snapshot()));await refreshSessions();}catch(e){announce('Local save failed: '+e.message,true);}finally{saving=false;if(saveAgain){saveAgain=false;saveSession();}}
}
function scheduleSave(){if(restoring)return;clearTimeout(saveTimer);saveTimer=setTimeout(saveSession,350);}
async function waitSave(){clearTimeout(saveTimer);while(saving)await new Promise(r=>setTimeout(r,30));await saveSession();while(saving)await new Promise(r=>setTimeout(r,30));}
async function switchSession(id){
 if(restoring||document.querySelector('[aria-busy=true]')||$('export-all').disabled)return;
 await waitSave();restoring=true;
 try{
 const record=id?await dbOp('readonly',s=>s.get(id)):null;if(id&&!record)throw Error('Session not found');
 ++fontRequest;sessionId=record?.id||crypto.randomUUID();$('session-name').value=record?.name||'Session '+new Date().toLocaleString();
 settings={...DEFAULT_SETTINGS,...record?.settings,...temporalSettings(record?.settings)};glyphs=record?.glyphs||characters();selected=record?.selected||'A';
 shaderHistory.splice(0,shaderHistory.length,...(record?.history||[]));undo.disabled=!shaderHistory.length;
 const defaults={'custom-chars':'','texture-shape':'Plane',seamless:false,'ai-prompt':'','refine-prompt':'',lighting:true,ambient:'1.15','ai-effort':'medium','photo-direction':''};
 for(const key of sessionFields){const el=$(key),value=record?.fields?.[key]??defaults[key];if(el.type==='checkbox')el.checked=value;else el.value=value;}
 ++materialImportRequest;$('import-status').textContent='';
 $('reference-clear').click();fontData=null;photoOutlines=null;photoDraft=record?.photoDraft||null;clearCache();writeControls();
 photoEditor.resetWorkspace();photoEditor.restore(photoDraft,record?.photoActive);updateFontControls();
 if(record?.photoActive&&photoDraft)setPhotoFont(photoDraft);
 else if(record?.font){fontData=parseFont(record.font.bytes,record.font.name);fontSelector.value='__import__';await installGridFont(fontData);}
 else{fontSelector.value=FONT_OPTIONS[0][1];await chooseFont(fontSelector.value);}
 source.value=record?.source||NEUTRAL_MATERIAL;compile();clock=0;playing=false;syncTimeline();updateUniforms();
 renderGrid();showStep(record?.step??1);if(creationMode==='texture')renderTexture();else renderSelected();
 }catch(e){announce('Session load failed: '+e.message,true);}finally{restoring=false;await saveSession();}
}
$('sessions').onchange=e=>{const id=e.target.value;if(id&&id!==sessionId)switchSession(id);};
$('new-session').onclick=()=>switchSession(null);
$('delete-session').onclick=async()=>{if(restoring||document.querySelector('[aria-busy=true]')||$('export-all').disabled)return;if(!confirm('Delete this local session?'))return;clearTimeout(saveTimer);while(saving)await new Promise(r=>setTimeout(r,30));await dbOp('readwrite',s=>s.delete(sessionId));sessionId=crypto.randomUUID();await switchSession(null);};
document.addEventListener('input',e=>{if(e.target.id!=='key-password')scheduleSave();});
document.addEventListener('change',scheduleSave);document.addEventListener('click',e=>{if(e.target.closest('[data-step],#prev-step,#next-step,#glyph-grid,#undo-refine'))scheduleSave();});
writeControls();renderGrid();$('session-name').value='Session '+new Date().toLocaleString();showStep(1);chooseFont(FONT_OPTIONS[0][1]).then(saveSession);refreshSessions().catch(e=>announce('Local storage unavailable: '+e.message,true));
