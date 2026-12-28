import {composeLayers} from './layers.js';
import {setupFonts} from './fonts.js';
import {setupAudio} from './denoise.js';
import {fragment, makeMaterial} from './shader-material.js';
import {createFullscreenController, bindPreviewTaps} from './preview-fullscreen.js?v=tap1';
import {temporalSettings,restoreTemporalSettings,advanceTime,temporalSample,temporalContract} from './temporal.js?v=speed1';
import {convertShader} from './import-shader.js';

import * as THREE from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {DEFAULT_SETTINGS,NEUTRAL_MATERIAL} from './format.js?v=edges1';
import {download,readMaterialFile} from './package.js?v=import-formats1';
import {initSceneEditor} from './scene-editor.js?v=morph2';
import {initAI} from './ai.js?v=fonts1';

const $=id=>document.getElementById(id);
for(const button of document.querySelectorAll('[data-file-input]')){
 button.onclick=()=>$(button.dataset.fileInput).click();
}
const status=$('status'),source=$('source'),sourceRefine=$('source-refine');
const errors=$('errors'),errorsRefine=$('errors-refine');
let settings={...DEFAULT_SETTINGS};
const newLayer=()=>({source:NEUTRAL_MATERIAL,blend:'normal',opacity:100,history:[]});
let layers=[newLayer()],layerIndex=0;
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
function compile(){
 try{
   const code=combined(source.value);
   checkShader(code);
   const materials=[0,1,2].map(index=>makeMaterial(code,settings,index,false)),old=activeMaterials;
   activeMaterials=materials;activeSource=source.value;layers[layerIndex].source=activeSource;updateUniforms();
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

const controls={'base-color':'baseColor',palette:'palette','texture-style':'style','texture-scale':'scale',
 speed:'speed',duration:'duration','phase-mode':'phaseMode'};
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
for(const id of ['base-color','palette','texture-style','texture-scale','speed','duration','phase-mode']){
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
const account=document.documentElement.dataset.account;

let sceneEditor, editingScene=false, editingAudio=false;
const fullscreen = createFullscreenController({
 canvas, container:$('preview'), document, orientation:screen.orientation,
 mobile:navigator.userAgentData?.mobile === true || window.matchMedia('(pointer: coarse)').matches,
 onChange:value=>{cancelPreviewTap();sceneEditor?.setFullscreen(value && editingScene);}
});
function togglePreviewFullscreen() {
 if(editingScene && !fullscreen.isActive())sceneEditor?.preparePlayback();
 return fullscreen.toggle();
}
const cancelPreviewTap = bindPreviewTaps(canvas, {
 onTap:()=>sceneEditor?.togglePassengerPlayback(),
 onDoubleTap:togglePreviewFullscreen,
 canTap:()=>editingScene && sceneEditor?.isPassenger()
});
$('scene-passenger').addEventListener('change',cancelPreviewTap);
canvas.addEventListener('keydown',event=>{
 if(event.key==='Enter'&&!event.repeat){event.preventDefault();togglePreviewFullscreen();}
});
document.addEventListener('keydown',event=>{
 if(event.key==='Escape')fullscreen.closeExpanded();
});
function frame(now){
 const dt=document.hidden?0:Math.max(0,(now-previous)/1000);previous=now;
 if($('preview').hidden){requestAnimationFrame(frame);return;}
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
function rememberShader(code){if(code!==activeSource){try{checkShader(combined(code));shaderHistory.push(code);if(shaderHistory.length>50)shaderHistory.shift();undo.disabled=false;}catch{}}}
undo.onclick=()=>{if(!shaderHistory.length||document.querySelector('[aria-busy=true]'))return;source.value=shaderHistory.pop();compile();undo.disabled=!shaderHistory.length;};
const ai=initAI({source,errors,compile,onBeforeChange:rememberShader,configuration:()=>({...settings,temporal:temporalContract(settings),mode:'texture',seamless:settings.seamless===true,previewShape:'Plane',
 referenceUsed:Boolean($('reference-preview').src)}),
 onSuccess:()=>{sourceRefine.value=source.value;showStep(3);scheduleSave();}});
function combined(code) {
 return composeLayers(layers.map((layer,i)=>i===layerIndex ? {...layer,source:code} : layer));
}
function displayLayer(){
 const layer=layers[layerIndex];
 $('layer-select').replaceChildren(...layers.map((_,i)=>new Option('Layer '+(i+1)+(i===0?' · Base':''),i)));
 $('layer-select').value=layerIndex;
 $('layer-add').disabled=layers.length===3;
 $('layer-remove').disabled=layers.length===1;
 $('layer-blend').disabled=layerIndex===0;
 $('layer-blend').value=layerIndex===0?'normal':layer.blend;
 $('layer-opacity').value=layer.opacity;
 $('layer-value').textContent=layer.opacity+'%';
 $('layer-help').textContent=layerIndex===0 ? 'Add up to two layers above the base. Import and AI target the selected layer.' :
  'Sample earlier layers with texture(iChannel0, uv)'+(layerIndex===2?' or texture(iChannel1, uv)':'')+'. Color and animation controls are shared.';
 source.value=sourceRefine.value=layer.source;
 shaderHistory.splice(0,shaderHistory.length,...layer.history);
 undo.disabled=!shaderHistory.length;
 compile();
}
function switchLayers(action){
 if(document.querySelector('[aria-busy=true]')){ $('layer-select').value=layerIndex;return; }
 clearTimeout(compileTimer);
 ++materialImportRequest;
 Object.assign(layers[layerIndex],{source:source.value,history:[...shaderHistory]});
 if(action()===false)return;
 displayLayer();
 scheduleSave();
}
$('layer-select').onchange=e=>switchLayers(()=>{layerIndex=Number(e.target.value);});
$('layer-add').onclick=()=>switchLayers(()=>{
 if(layers.length<3){
  layers.push({...newLayer(),opacity:50});
  layerIndex=layers.length-1;
 }
});
$('layer-remove').onclick=()=>switchLayers(()=>{
 if(layers.length>1){
  if(layers.slice(layerIndex+1).some(l=>/\biChannel[01]\b/.test(l.source))){
   announce('Remove channel references in later layers before removing this layer.',true);
   return false;
  }
  layers.splice(layerIndex,1);
  layerIndex=Math.min(layerIndex,layers.length-1);
  layers[0].blend='normal';
 }
});
$('layer-blend').onchange=e=>{layers[layerIndex].blend=e.target.value;compile();};
$('layer-opacity').oninput=e=>{
 layers[layerIndex].opacity=e.target.valueAsNumber;
 $('layer-value').textContent=e.target.value+'%';
 clearTimeout(compileTimer);compileTimer=setTimeout(compile,80);
};
function currentShader(){
 const code=combined(source.value);
 checkShader(code);
 readControls();
 return {source:code, baseColor:settings.baseColor, scale:settings.scale, speed:settings.speed,
  duration:settings.duration,phaseMode:settings.phaseMode,phaseSpread:settings.phaseSpread,side:settings.side};
}
$('export-all').onclick=()=>{
 try{
  download(new Blob([currentShader().source],{type:'text/plain'}),'material.glsl');
  $('export-status').textContent='material.glsl exported.';
 }catch(error){$('export-status').textContent=error.message;}
};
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
  const converted=convertShader(material.source,layerIndex);checkShader(combined(converted.code));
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
 try{const result=convertShader($('external-source').value,layerIndex);checkShader(combined(result.code));const old=activeSource;source.value=result.code;compile();rememberShader(old);showStep(3);scheduleSave();$('import-status').textContent=result.format+' imported successfully.';}
 catch(e){$('import-status').textContent=e.message;}
};


$('texture-editor').hidden=false;
const dbPromise=new Promise((resolve,reject)=>{const r=indexedDB.open(account?'shaderlab-sessions-'+account:'shaderlab-sessions',1);r.onupgradeneeded=()=>r.result.createObjectStore('sessions',{keyPath:'id'});r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});
const draftId='material-draft-v1';
let restoring=true,saving=false,saveAgain=false,saveTimer;
const draftFields=['ai-prompt','refine-prompt','ai-effort'];
function dbOp(mode,fn){return dbPromise.then(db=>new Promise((resolve,reject)=>{const tx=db.transaction('sessions',mode),r=fn(tx.objectStore('sessions'));tx.oncomplete=()=>resolve(r.result);tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error); }));}
function snapshot(){
 readControls();
 return {id:draftId,updated:Date.now(),settings:{...settings},source:activeSource,history:[...shaderHistory],
  step,layerIndex,layers:layers.map((layer,i)=>i===layerIndex ? {...layer,source:source.value,history:[...shaderHistory]} : layer),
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
   layers=record.layers ?? [{...newLayer(),source:record.source||NEUTRAL_MATERIAL,history:record.history||[]}];
   layerIndex=record.layerIndex ?? 0;
   for(const id of draftFields){
    const element=$(id),value=record.fields?.[id];
    if(value===undefined)continue;
    if(element.type==='checkbox')element.checked=value;else element.value=value;
   }
   writeControls();
   displayLayer();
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
document.addEventListener('input',e=>{if(!editingScene&&!editingAudio&&e.target.id!=='key-password')scheduleSave();});
document.addEventListener('change',e=>{if(!editingScene&&!editingAudio&&!e.target.closest('#key-dialog'))scheduleSave();});
document.addEventListener('click',e=>{if(e.target.closest('[data-step],#prev-step,#next-step,#undo-refine'))scheduleSave();});
document.addEventListener('visibilitychange',()=>{
 if(document.hidden&&saveTimer){clearTimeout(saveTimer);saveTimer=undefined;saveDraft();}
});
writeControls();displayLayer();showStep(1);restoreDraft();

sceneEditor=initSceneEditor({
 canvas,checkShader,makeMaterial,ai,
 restore:()=>dbOp('readonly',store=>store.get('scene-draft-v2')),
 save:record=>dbOp('readwrite',store=>store.put({...record,id:'scene-draft-v2'}))
});

setupAudio({attach:sceneEditor.attachVoice});
setupFonts({ai,attach:sceneEditor.attachFont,setWorkspace});
function setWorkspace(workspace){
 cancelPreviewTap();
 editingScene=workspace==='scene';
 editingAudio=workspace==='audio';
 orbit.enabled=workspace==='material';
 $('audio-editor').hidden=!editingAudio;
 $('fonts-editor').hidden=workspace!=='fonts';
 $('preview').hidden=editingAudio||workspace==='fonts';
 if(!editingAudio) for(const audio of $('audio-editor').querySelectorAll('audio'))audio.pause();
 sceneEditor.setActive(editingScene);
 sceneEditor.setFullscreen(editingScene && fullscreen.isActive());
 for(const id of ['scene-editor','scene-controls','scene-timeline'])$(id).hidden=!editingScene;
 for(const id of ['material-editor','material-preview-header','material-preview-foot'])$(id).hidden=workspace!=='material';
 for(const button of document.querySelectorAll('.workspace-switch button')) {
   button.setAttribute('aria-pressed',String(button.id==='workspace-'+workspace));
 }
 $('status').hidden=workspace!=='material';
 $('canvas').setAttribute('aria-describedby',editingScene?'scene-controls':'fullscreen-help');
}
for(const name of ['material','fonts','scene','audio']) $('workspace-'+name).onclick=()=>setWorkspace(name);

if (account && /^\?project=[a-f0-9]{32}$/.test(location.search)) setWorkspace('scene');
