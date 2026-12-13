import {createFullscreenController} from './preview-fullscreen.js?v=scene-autoplay1';
import {temporalSettings,restoreTemporalSettings,advanceTime,temporalSample,temporalContract} from './temporal.js?v=speed1';
import {convertShader} from './import-shader.js';

import * as THREE from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {DEFAULT_SETTINGS,NEUTRAL_MATERIAL} from './format.js?v=edges1';
import {download,readMaterialFile} from './package.js?v=import-formats1';
import {initSceneEditor} from './scene-editor.js?v=object-effect1';
import {initAI} from './ai.js?v=scenes2';

const $=id=>document.getElementById(id);
for(const button of document.querySelectorAll('[data-file-input]')){
 button.onclick=()=>$(button.dataset.fileInput).click();
}
const status=$('status'),source=$('source'),sourceRefine=$('source-refine');
const errors=$('errors'),errorsRefine=$('errors-refine');
let settings={...DEFAULT_SETTINGS};
let activeSource=NEUTRAL_MATERIAL,activeMaterials=[],mesh=null,step=0,clock=0,previous=performance.now();
source.value=NEUTRAL_MATERIAL;sourceRefine.value=source.value;

function announce(message,isError=false){
 status.textContent=message;status.style.color=isError?'#ffa5af':'#aaf3d7';
}
function showStep(index){
 const flow=[1,3,4];step=flow.includes(index)?index:1;
 document.querySelectorAll('[data-panel]').forEach(p=>p.hidden=Number(p.dataset.panel)!==step);
 document.querySelectorAll('[data-step]').forEach(b=>b.setAttribute('aria-current',Number(b.dataset.step)===step?'step':'false'));
 $('prev-step').disabled=step===1;$('next-step').disabled=step===4;
 if(!mesh)renderTexture();
}
document.querySelectorAll('[data-step]').forEach(b=>b.onclick=()=>showStep(Number(b.dataset.step)));
$('prev-step').onclick=()=>showStep(({3:1,4:3})[step]??1);
$('next-step').onclick=()=>showStep(({1:3,3:4})[step]??4);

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
   const sample=temporalSample(clock,settings,0,1,0);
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
   const materials=[0,1,2].map(index=>makeMaterial(source.value,settings,index,false)),old=activeMaterials;
   activeMaterials=materials;activeSource=source.value;updateUniforms();
   if(mesh)mesh.material=materials[0];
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

const controls={'base-color':'baseColor',palette:'palette','texture-style':'style','texture-scale':'scale',
 speed:'speed',duration:'duration','phase-mode':'phaseMode','phase-spread':'phaseSpread'};
function readControls(){
 for(const [id,key] of Object.entries(controls)){
  const input=$(id);
  settings[key]=['number','range'].includes(input.type)?input.valueAsNumber:input.value;
 }
 Object.assign(settings,temporalSettings(settings));
}
function writeControls(){
 for(const [id,key] of Object.entries(controls))$(id).value=settings[key];
 $('texture-scale-value').textContent=Number(settings.scale).toFixed(1);
 updateSpeedLabel();
}
for(const id of ['base-color','palette','texture-style','texture-scale','speed','duration','phase-mode','phase-spread' ]){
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
let sceneEditor, editingScene=false;
const fullscreen = createFullscreenController({
 canvas, container:$('preview'), document, orientation:screen.orientation,
 mobile:navigator.userAgentData?.mobile === true || window.matchMedia('(pointer: coarse)').matches,
 onChange:value=>sceneEditor?.setFullscreen(value && editingScene)
});
function togglePreviewFullscreen() {
 if(editingScene && !fullscreen.isActive())sceneEditor?.preparePlayback();
 return fullscreen.toggle();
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
  togglePreviewFullscreen();
 }else previousTap=event;
});
canvas.addEventListener('dblclick',event=>{
 if(event.timeStamp-lastTouchEnd>MAX_TAP_INTERVAL)togglePreviewFullscreen();
});
canvas.addEventListener('keydown',event=>{
 if(event.key==='Enter'&&!event.repeat){event.preventDefault();togglePreviewFullscreen();}
});
document.addEventListener('keydown',event=>{
 if(event.key==='Escape')fullscreen.closeExpanded();
});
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
const ai=initAI({source,errors,compile,onBeforeChange:rememberShader,configuration:()=>({...settings,temporal:temporalContract(settings),mode:'texture',seamless:settings.seamless===true,previewShape:'Plane',
 referenceUsed:Boolean($('reference-preview').src)}),
 onSuccess:()=>{sourceRefine.value=source.value;showStep(3);scheduleSave();}});
function currentShader(){
 checkShader(source.value);
 readControls();
 return {source:source.value, baseColor:settings.baseColor, scale:settings.scale, speed:settings.speed,
  duration:settings.duration,phaseMode:settings.phaseMode,phaseSpread:settings.phaseSpread,side:settings.side};
}
$('export-all').onclick=()=>{
 try{
  download(new Blob([currentShader().source],{type:'text/plain'}),'material.glsl');
  $('export-status').textContent='material.glsl exported.';
 }catch(error){$('export-status').textContent=error.message;}
};
let deferredInstall=null;
window.addEventListener('beforeinstallprompt',e=>{
 e.preventDefault();deferredInstall=e;$('install-app').hidden=false;
});
$('install-app').onclick=async()=>{if(!deferredInstall)return;await deferredInstall.prompt();deferredInstall=null;$('install-app').hidden=true;};
if('serviceWorker' in navigator)navigator.serviceWorker.register('./sw.js').catch(console.warn);

function renderTexture(){
 if(mesh)scene.remove(mesh);
 const textureGeometry=new THREE.PlaneGeometry(1.4,1.4);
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
  const material=await readMaterialFile(file);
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
const dbPromise=new Promise((resolve,reject)=>{const r=indexedDB.open('shaderlab-sessions',1);r.onupgradeneeded=()=>r.result.createObjectStore('sessions',{keyPath:'id'});r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});
const draftId='material-draft-v1';
let restoring=true,saving=false,saveAgain=false,saveTimer;
const draftFields=['ai-prompt','refine-prompt','ai-effort'];
function dbOp(mode,fn){return dbPromise.then(db=>new Promise((resolve,reject)=>{const tx=db.transaction('sessions',mode),r=fn(tx.objectStore('sessions'));tx.oncomplete=()=>resolve(r.result);tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error); }));}
function snapshot(){
 readControls();
 return {id:draftId,updated:Date.now(),settings:{...settings},source:activeSource,history:[...shaderHistory],
  step,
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
   record=previous.filter(item=>!item.id.startsWith('scene-draft')).reduce((latest,item)=>!latest||item.updated>latest.updated?item:latest,null);
   oldDraft=Boolean(record);
  }
  if(record){
   settings={...DEFAULT_SETTINGS,...record.settings,...restoreTemporalSettings(record.settings)};
   settings.seamless=(record.settings?.seamless??record.fields?.seamless)===true;
   shaderHistory.push(...(record.history||[]));
   undo.disabled=!shaderHistory.length;
   for(const id of draftFields){
    const element=$(id),value=record.fields?.[id];
    if(value===undefined)continue;
    if(element.type==='checkbox')element.checked=value;else element.value=value;
   }
   writeControls();
   source.value=record.source||NEUTRAL_MATERIAL;
   compile();
   showStep(record.step??1);
  }
 }catch(error){
  warning=error.message;
  oldDraft=false;
 }finally{
  restoring=false;
  workspace.inert=false;
 }
 if(oldDraft)await saveDraft();
 if(warning)announce('Local draft could not be restored: '+warning,true);
}
document.addEventListener('input',e=>{if(!editingScene&&e.target.id!=='key-password')scheduleSave();});
document.addEventListener('change',e=>{if(!editingScene&&!e.target.closest('#key-dialog'))scheduleSave();});
document.addEventListener('click',e=>{if(e.target.closest('[data-step],#prev-step,#next-step,#undo-refine'))scheduleSave();});
document.addEventListener('visibilitychange',()=>{
 if(document.hidden&&saveTimer){clearTimeout(saveTimer);saveTimer=undefined;saveDraft();}
});
writeControls();showStep(1);restoreDraft();

sceneEditor=initSceneEditor({
 canvas,checkShader,makeMaterial,ai,
 currentShader,
 restore:()=>dbOp('readonly',store=>store.get('scene-draft-v2')),
 save:record=>dbOp('readwrite',store=>store.put({...record,id:'scene-draft-v2'}))
});

function setWorkspace(value){
 editingScene=value;
 orbit.enabled=!editingScene;
 sceneEditor.setActive(editingScene);
 sceneEditor.setFullscreen(editingScene && fullscreen.isActive());
 for(const id of ['scene-editor','scene-controls','scene-timeline'])$(id).hidden=!editingScene;
 for(const id of ['material-editor','material-preview-header','material-preview-foot'])$(id).hidden=editingScene;
 $('workspace-material').setAttribute('aria-pressed',String(!editingScene));
 $('workspace-scene').setAttribute('aria-pressed',String(editingScene));
 $('status').hidden=editingScene;
 $('canvas').setAttribute('aria-describedby',editingScene?'scene-controls':'fullscreen-help');
}
$('workspace-material').onclick=()=>setWorkspace(false);
$('workspace-scene').onclick=()=>setWorkspace(true);
