import {temporalSettings,restoreTemporalSettings,advanceTime,temporalSample,temporalContract} from './temporal.js?v=speed1';
import {convertShader} from './import-shader.js';

import * as THREE from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {DEFAULT_SETTINGS,NEUTRAL_MATERIAL,characters,glyphId} from './format.js?v=edges1';
import {FONT_OPTIONS,loadFont,parseFont,buildGeometry,buildPreviewEdges} from './geometry.js?v=edges1';
import {buildAlphabetArchive,exportPackage,importMaterialArchive} from './package.js?v=scenes1';
import {initSceneEditor} from './scene-editor.js';
import {initAI} from './ai.js?v=local-files1';
import {initPhotoEditor,isPhotoFile} from './photo-editor.js?v=local-files1';
import {outlineFont} from './photo-glyphs.js?v=photo2';

const $=id=>document.getElementById(id);
for(const button of document.querySelectorAll('[data-file-input]')){
 button.onclick=()=>$(button.dataset.fileInput).click();
}
const status=$('status'),source=$('source'),sourceRefine=$('source-refine');
const errors=$('errors'),errorsRefine=$('errors-refine');
let creationMode='texture',textureGeometry=null;
let settings={...DEFAULT_SETTINGS},glyphs=characters(),selected='A';
let photoOutlines=null,photoDraft=null;
let fontData=null,geometryCache=new Map(),loadedPackage=null,fontRequest=0;
let previewEdges=null;
const edgeMaterial=new THREE.LineBasicMaterial({transparent:true,depthWrite:false,toneMapped:false});
let activeSource=NEUTRAL_MATERIAL,activeMaterials=[],mesh=null,step=0,clock=0,previous=performance.now();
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
 $('selected-title').hidden=editingScene||mode==='texture';
 $('glyph-grid').hidden=editingScene||mode==='texture';document.querySelector('.grid-title').hidden=$('glyph-grid').hidden;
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
function makeMaterial(code, configuration, index, edges=false){
 return new THREE.ShaderMaterial({
  glslVersion:THREE.GLSL3,vertexShader:VERTEX,fragmentShader:fragment(code),
  transparent:true,side:THREE.DoubleSide,
  polygonOffset:edges,polygonOffsetFactor:1,polygonOffsetUnits:1,
  uniforms:{
   uAmbient:{value:1.15},uLighting:{value:1},iTime:{value:0},u_time:{value:0},u_phase:{value:0},uScale:{value:Number(configuration.scale)},
   uPrimary:{value:new THREE.Color(configuration.baseColor)},uSecondary:{value:new THREE.Color(configuration.side)},
   uFaceTint:{value:new THREE.Color([configuration.front,configuration.back,configuration.side][index])}
  }
 });
}
function compile(){
 try{
   checkShader(source.value);
   const materials=[0,1,2].map(index=>makeMaterial(source.value,settings,index,Boolean(previewEdges))),old=activeMaterials;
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
  scale:Number($('texture-scale').value),
  ...temporalSettings({speed:$('speed').value,duration:$('duration').value,
   phaseMode:$('phase-mode').value,phaseSpread:$('phase-spread').value}),
  extrusion:$('extrusion').value,
  depth:Number($('depth').value),bevel:Number($('bevel').value),
  radius:Number($('radius').value),segments:Number($('segments').value),
  twist:Number($('twist').value),front:$('front').value,back:$('back').value,side:$('side').value
 };
}
function writeControls(){
 for(const [id,value] of [['base-color',settings.baseColor],['extra-accents',settings.extras],['extra-punctuation',settings.punctuation],
 ['font-weight',settings.weight],['font-italic',settings.italic],['palette',settings.palette],
 ['texture-style',settings.style],['texture-scale',settings.scale],
 ['duration',settings.duration],['phase-mode',settings.phaseMode],
 ['phase-spread',settings.phaseSpread],['speed',settings.speed],['extrusion',settings.extrusion],['depth',settings.depth],
 ['bevel',settings.bevel],['radius',settings.radius],['segments',settings.segments],
 ['twist',settings.twist],['front',settings.front],['back',settings.back],['side',settings.side]]){
  const element=$(id);if(element.type==='checkbox')element.checked=Boolean(value);else element.value=value;
 }
 for(const input of profileControls)input.value=settings[input.dataset.profile];
 $('preview-edge-color').disabled=!$('preview-edges').checked;
 $('texture-scale-value').textContent=Number(settings.scale).toFixed(1);
 updateParameters();updateSpeedLabel();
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
function removePreviewEdges(){
 if(!previewEdges)return;
 previewEdges.removeFromParent();
 previewEdges.geometry.dispose();
 previewEdges=null;
 for(const material of activeMaterials)material.polygonOffset=false;
}
function updatePreviewEdges(){
 const enabled=$('preview-edges').checked,color=$('preview-edge-color');
 color.disabled=!enabled;
 if(!enabled||creationMode==='texture'||!mesh){removePreviewEdges();return;}
 edgeMaterial.color.set(color.value);
 if(previewEdges)return;
 previewEdges=new THREE.LineSegments(buildPreviewEdges(mesh.geometry),edgeMaterial);
 previewEdges.renderOrder=1;
 mesh.add(previewEdges);
 for(const material of activeMaterials)material.polygonOffset=true;
}
$('preview-edges').addEventListener('change',updatePreviewEdges);
$('preview-edge-color').addEventListener('input',updatePreviewEdges);

function clearCache(){
 removePreviewEdges();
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
   removePreviewEdges();
   if(mesh)scene.remove(mesh);
   mesh=null;
   $('selected-title').textContent=selected+' · Missing outline';
   announce('Capture or generate '+selected+' in Alphabet.');
   return;
  }
  const geometry=geometryFor(selected),next=new THREE.Mesh(geometry,activeMaterials);
  removePreviewEdges();
  if(mesh)scene.remove(mesh);
  mesh=next;scene.add(next);updatePreviewEdges();updateUniforms();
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
$('font-file').onchange=async e=>{
 const file=e.target.files?.[0];
 e.target.value='';
 if(!file||photoEditor.isGenerating())return;
 if(isPhotoFile(file)){
  ++fontRequest;
  photoEditor.selectImage(file);
  return;
 }
 photoEditor.clearSelection();
 try{
  if(file.size>16*1024*1024)throw Error('Font limited to 16 MB');
  const ticket=++fontRequest;
  const bytes=await file.arrayBuffer();
  if(ticket!==fontRequest||photoEditor.isGenerating())return;
  const data=parseFont(bytes,file.name);
  fontData=data;settings.family=data.name;fontSelector.value='__import__';loadedPackage=null;clearPhotoFont();
  await installGridFont(data);if(ticket!==fontRequest)return;clearCache();renderSelected();scheduleSave();
  announce(file.name+' imported.');
 }catch(error){if(ticket===fontRequest)announce(error.message,true);}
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
for(const id of ['base-color','palette','texture-style','texture-scale','speed','duration','phase-mode','phase-spread','front','back','side']){
 $(id).addEventListener('input',()=>{
   readControls();$('texture-scale-value').textContent=Number(settings.scale).toFixed(1);
   clock=Math.min(clock,settings.duration);
   if(id==='speed')previous=performance.now();
   updateSpeedLabel();updateUniforms();
 });
}
function updateSpeedLabel(){
 $('speed-value').textContent=settings.speed+'×';
}
document.addEventListener('visibilitychange',()=>{previous=performance.now();});
let expandedPreview=false,fullscreenPending=false;
const outsidePreview=[document.querySelector('header'),document.querySelector('.editor')];
function setExpandedPreview(expanded){
 expandedPreview=expanded;
 document.body.classList.toggle('preview-expanded',expanded);
 for(const element of outsidePreview)element.inert=expanded;
 canvas.focus({preventScroll:true});
}
async function toggleFullscreen(){
 if(fullscreenPending)return;
 if(expandedPreview){setExpandedPreview(false);return;}
 fullscreenPending=true;
 try{
  if(document.fullscreenElement===canvas){await document.exitFullscreen();return;}
  if(document.fullscreenEnabled&&canvas.requestFullscreen){
   try{await canvas.requestFullscreen();return;}catch{}
  }
  setExpandedPreview(true);
 }finally{
  fullscreenPending=false;
 }
}

const MAX_TAP_DISTANCE=24,MAX_TAP_INTERVAL=350;
let contact,previousTap,lastTouchEnd=-Infinity;
const tapDistance=(first,second)=>Math.hypot(first.clientX-second.clientX,first.clientY-second.clientY);
function resetTap(){contact=previousTap=undefined;}
canvas.addEventListener('pointerdown',event=>{
 if(event.pointerType!=='touch')return;
 if(!event.isPrimary){resetTap();return;}
 contact=event;
});
canvas.addEventListener('pointermove',event=>{
 if(contact?.pointerId===event.pointerId&&tapDistance(contact,event)>MAX_TAP_DISTANCE)resetTap();
});
canvas.addEventListener('pointercancel',event=>{
 if(event.pointerType==='touch')resetTap();
});
canvas.addEventListener('pointerup',event=>{
 if(event.pointerType!=='touch')return;
 lastTouchEnd=event.timeStamp;
 const start=contact;
 contact=undefined;
 if(start?.pointerId!==event.pointerId||event.timeStamp-start.timeStamp>MAX_TAP_INTERVAL||
    tapDistance(start,event)>MAX_TAP_DISTANCE){previousTap=undefined;return;}
 if(previousTap&&event.timeStamp-previousTap.timeStamp<=MAX_TAP_INTERVAL&&
    tapDistance(previousTap,event)<=MAX_TAP_DISTANCE){
  previousTap=undefined;
  toggleFullscreen();
 }else previousTap=event;
});
canvas.addEventListener('dblclick',event=>{
 if(event.timeStamp-lastTouchEnd>MAX_TAP_INTERVAL)toggleFullscreen();
});
canvas.addEventListener('keydown',event=>{
 if(event.key==='Enter'&&!event.repeat){event.preventDefault();toggleFullscreen();}
});
document.addEventListener('keydown',event=>{
 if(event.key==='Escape'&&expandedPreview)setExpandedPreview(false);
});
let sceneEditor, editingScene=false;
function frame(now){
 const dt=document.hidden?0:Math.max(0,(now-previous)/1000);previous=now;
 if(!editingScene&&settings.speed>0){
  clock=advanceTime(clock,dt,settings);
  updateUniforms();
 }
 const viewCamera=editingScene?sceneEditor.camera:camera;
 const width=Math.max(2,Math.floor(canvas.clientWidth)),height=Math.max(2,Math.floor(canvas.clientHeight));
 const pixelRatio=Math.min(window.devicePixelRatio||1,2);
 if(renderer.domElement.width!==Math.round(width*pixelRatio)||renderer.domElement.height!==Math.round(height*pixelRatio)){
  renderer.setSize(width,height,false);
 }
 if(viewCamera.aspect!==width/height){
  viewCamera.aspect=width/height;viewCamera.updateProjectionMatrix();
 }
 if(editingScene)sceneEditor.frame(dt);else orbit.update();
 renderer.render(editingScene?sceneEditor.scene:scene,viewCamera);requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
const shaderHistory=[];
const undo=$('undo-refine');
function rememberShader(code){if(code!==activeSource){try{checkShader(code);shaderHistory.push(code);if(shaderHistory.length>50)shaderHistory.shift();undo.disabled=false;}catch{}}}
undo.onclick=()=>{if(!shaderHistory.length||document.querySelector('[aria-busy=true]'))return;source.value=shaderHistory.pop();compile();undo.disabled=!shaderHistory.length;};
const ai=initAI({source,errors,compile,onBeforeChange:rememberShader,configuration:()=>({...settings,temporal:temporalContract(settings),mode:creationMode,seamless:settings.seamless===true,previewShape:'Plane',
 fontName:fontData?.name,characters:glyphs.length,referenceUsed:Boolean($('reference-preview').src)}),
 onSuccess:()=>{sourceRefine.value=source.value;showStep(3);scheduleSave();}});
const photoEditor=initPhotoEditor({targets:()=>glyphs,selected:()=>selected,onChange:setPhotoFont,ai,
 useMaterialReference:url=>{ai.useReference(url,'Lettering photo · sent during material generation.');showStep(1);scheduleSave();}});
function alphabetOptions(onProgress){
 if(!fontData)throw Error('Load a font first.');
 if(photoEditor.isGenerating())throw Error('Wait for glyph generation to finish.');
 if(photoOutlines){
  const missing=glyphs.filter(character=>!Object.hasOwn(photoOutlines,character)).length;
  if(missing)throw Error(missing+' glyphs are missing. Complete the Alphabet before exporting.');
 }
 if(source.value!==activeSource||errors.textContent)throw Error('Fix GLSL before exporting.');
 readControls();
 const snapshot={...settings,seamless:settings.seamless===true}, exportFont=fontData;
 return {glyphs:[...glyphs],geometryFor:character=>buildGeometry(exportFont.font,character,snapshot),
  disposeGeometry:true,settings:snapshot,fontData:exportFont,source:activeSource,full:true,onProgress};
}
async function doExport(){
 const button=$('export-all'),progress=$('export-status');button.disabled=true;
 try{
  const options=alphabetOptions((done,total)=>{button.textContent='Exporting… '+done+'/'+total;});
  await exportPackage(options);
  progress.textContent='Full package exported · '+options.glyphs.length+' glyphs.';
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
 removePreviewEdges();
 if(mesh)scene.remove(mesh);
 textureGeometry?.dispose();
 textureGeometry=new THREE.PlaneGeometry(1.4,1.4);
 mesh=new THREE.Mesh(textureGeometry,activeMaterials[0]);scene.add(mesh);updateUniforms();
}

let materialImportRequest=0;
$('material-file').onchange=async e=>{
 const file=e.target.files[0];if(!file)return;
 e.target.value='';
 const request=++materialImportRequest;
 const isCurrent=()=>request===materialImportRequest;
 const status=$('import-status');status.textContent='Reading '+file.name+'…';
 try{
  const isSource=/\.(glsl|frag|fs|txt)$/i.test(file.name);
  if(isSource&&file.size>2*1024*1024)throw Error('GLSL source limited to 2 MB.');
  const material=isSource?{source:await file.text(),settings:{}}:await importMaterialArchive(await file.arrayBuffer());
  if(!isCurrent())return;
  const converted=convertShader(material.source);checkShader(converted.code);
  const params=material.settings;
  for(const key of ['baseColor','palette','style','scale','duration','phaseMode','phaseSpread','front','back','side']){
   if(typeof params[key]===typeof settings[key])settings[key]=params[key];
  }
  settings.seamless=params.seamless===true;
  const hasPlayback=typeof params.speed==='number'||typeof params.animation==='string';
  const playback=hasPlayback?restoreTemporalSettings({...settings,speed:params.speed,animation:params.animation}):temporalSettings(settings);
  settings={...settings,...playback};clock=0;previous=performance.now();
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


$('texture-editor').hidden=false;
$('export-heading').textContent='Export Full';
$('export-description').textContent='Complete ZIP: all glyph GLBs, shared GLSL material, parameters, source font and manifest.';
const dbPromise=new Promise((resolve,reject)=>{const r=indexedDB.open('shaderlab-sessions',1);r.onupgradeneeded=()=>r.result.createObjectStore('sessions',{keyPath:'id'});r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});
const draftId='working-draft';
let restoring=true,saving=false,saveAgain=false,saveTimer;
const draftFields=['custom-chars','ai-prompt','refine-prompt','ai-effort','photo-direction','preview-edges','preview-edge-color'];
function dbOp(mode,fn){return dbPromise.then(db=>new Promise((resolve,reject)=>{const tx=db.transaction('sessions',mode),r=fn(tx.objectStore('sessions'));tx.oncomplete=()=>resolve(r.result);tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error); }));}
function snapshot(){
 readControls();
 return {id:draftId,updated:Date.now(),settings:{...settings},source:activeSource,history:[...shaderHistory],
  glyphs:[...glyphs],selected,step,photoDraft,photoActive:Boolean(photoOutlines),
  font:fontData&&!photoOutlines?{bytes:fontData.bytes,name:fontData.name}:null,
  fields:Object.fromEntries(draftFields.map(id=>[id,$(id).type==='checkbox'?$(id).checked:$(id).value]))};
}
async function saveDraft(){
 if(restoring)return;
 if(saving){saveAgain=true;return;}
 saving=true;
 try{await dbOp('readwrite',store=>store.put(snapshot()));}
 catch(e){announce('Local save failed: '+e.message,true);}
 finally{saving=false;if(saveAgain){saveAgain=false;saveDraft();}}
}
function scheduleSave(){
 if(restoring)return;
 clearTimeout(saveTimer);
 saveTimer=setTimeout(()=>{saveTimer=undefined;saveDraft();},350);
}
async function restoreDraft(){
 const workspace=document.querySelector('main');
 workspace.inert=true;
 let oldDraft=false,warning='';
 try{
  let record=await dbOp('readonly',store=>store.get(draftId));
  if(!record){
   const previous=await dbOp('readonly',store=>store.getAll());
   record=previous.filter(item=>item.id!=='scene-draft').reduce((latest,item)=>!latest||item.updated>latest.updated?item:latest,null);
   oldDraft=Boolean(record);
  }
  if(record){
   settings={...DEFAULT_SETTINGS,...record.settings,...restoreTemporalSettings(record.settings)};
   settings.seamless=(record.settings?.seamless??record.fields?.seamless)===true;
   glyphs=record.glyphs||characters();
   selected=record.selected||'A';
   shaderHistory.push(...(record.history||[]));
   undo.disabled=!shaderHistory.length;
   for(const id of draftFields){
    const element=$(id),value=record.fields?.[id];
    if(value===undefined)continue;
    if(element.type==='checkbox')element.checked=value;else element.value=value;
   }
   photoDraft=record.photoDraft||null;
   photoEditor.restore(photoDraft,record.photoActive);
   writeControls();
   updateFontControls();
   if(record.photoActive&&photoDraft)setPhotoFont(photoDraft);
   else if(record.font){
    fontData=parseFont(record.font.bytes,record.font.name);
    fontSelector.value=FONT_OPTIONS.find(([label])=>label===fontData.name)?.[1]||'__import__';
    installGridFont(fontData);
   }
   source.value=record.source||NEUTRAL_MATERIAL;
   compile();
   renderGrid();
   showStep(record.step??1);
   if(creationMode==='texture')renderTexture();else if(fontData)renderSelected();
  }
 }catch(error){
  warning=error.message;
  oldDraft=false;
 }finally{
  restoring=false;
  workspace.inert=false;
 }
 if(!fontData)await chooseFont(FONT_OPTIONS[0][1]);
 if(oldDraft)await saveDraft();
 if(warning)announce('Local draft could not be restored: '+warning,true);
}
document.addEventListener('input',e=>{if(!editingScene&&e.target.id!=='key-password')scheduleSave();});
document.addEventListener('change',e=>{if(!editingScene&&!e.target.closest('#key-dialog'))scheduleSave();});
document.addEventListener('click',e=>{if(e.target.closest('[data-step],#prev-step,#next-step,#glyph-grid,#undo-refine'))scheduleSave();});
document.addEventListener('visibilitychange',()=>{
 if(document.hidden&&saveTimer){clearTimeout(saveTimer);saveTimer=undefined;saveDraft();}
});
writeControls();renderGrid();showStep(1);restoreDraft();

sceneEditor=initSceneEditor({
 canvas,checkShader,makeMaterial,ai,
 alphabetArchive:async onProgress=>{
  const options=alphabetOptions(onProgress);
  return {name:options.fontData.name+'.vxa.zip', file:await buildAlphabetArchive(options)};
 },
 restore:()=>dbOp('readonly',store=>store.get('scene-draft')),
 save:record=>dbOp('readwrite',store=>store.put({...record,id:'scene-draft'}))
});

function setWorkspace(value){
 editingScene=value;
 orbit.enabled=!editingScene;
 sceneEditor.setActive(editingScene);
 for(const id of ['scene-editor','scene-controls','scene-timeline'])$(id).hidden=!editingScene;
 for(const id of ['material-editor','material-preview-header','material-preview-foot'])$(id).hidden=editingScene;
 $('workspace-material').setAttribute('aria-pressed',String(!editingScene));
 $('workspace-scene').setAttribute('aria-pressed',String(editingScene));
 $('selected-title').hidden=editingScene||creationMode==='texture';
 $('glyph-grid').hidden=editingScene||creationMode==='texture';
 document.querySelector('.grid-title').hidden=$('glyph-grid').hidden;
 $('status').hidden=editingScene;
 $('canvas').setAttribute('aria-describedby',editingScene?'scene-controls':'fullscreen-help');
}
$('workspace-material').onclick=()=>setWorkspace(false);
$('workspace-scene').onclick=()=>setWorkspace(true);
