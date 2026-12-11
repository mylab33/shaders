import {temporalContract} from './temporal.js?v=speed1';

import JSZip from 'jszip';
import * as THREE from 'three';
import {GLTFExporter} from 'three/addons/exporters/GLTFExporter.js';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {glyphId,makeManifest,validateManifest,assertSafePath} from './format.js';

export function download(blob,filename) {
  const u=URL.createObjectURL(blob),a=document.createElement('a');
  a.href=u;a.download=filename;document.body.append(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(u),2000);
}
export async function glbForGeometry(geometry,character,settings) {
  const colors=[settings.front,settings.back,settings.side].map(color=>
    new THREE.MeshStandardMaterial({color:color||'#aaaaaa',roughness:.8,metalness:0,side:THREE.DoubleSide}));
  const mesh=new THREE.Mesh(geometry,colors);mesh.name='glyph-'+glyphId(character);
  const glb=await new GLTFExporter().parseAsync(mesh,{binary:true,onlyVisible:true});
  colors.forEach(m=>m.dispose());
  return glb;
}
export async function buildAlphabetArchive({glyphs,geometryFor,settings,fontData,source,disposeGeometry=false,onProgress=()=>{}}) {
  const zip=new JSZip();
  const fontFile=fontData?.bytes?'fonts/source.'+(fontData.name?.toLowerCase().endsWith('.otf')?'otf':
    fontData.name?.toLowerCase().endsWith('.ttf')?'ttf':'woff'):null;
  const manifest=makeManifest(glyphs,settings,fontData?.name||'Unknown',fontFile);
  zip.file('manifest.json',JSON.stringify(manifest,null,2));
  zip.file('materials/surface.glsl',source);
  zip.file('materials/parameters.json',JSON.stringify({
    contract:'voxen-material/v1',temporal:temporalContract(settings),animation:settings.animation,
    speed:settings.speed,scale:settings.scale,
    palette:settings.palette,style:settings.style,
    faceColors:{front:settings.front,back:settings.back,side:settings.side},
    uniforms:{uPrimary:settings.baseColor||settings.front,uSecondary:settings.side,uScale:settings.scale}
  },null,2));
  if(fontFile)zip.file(fontFile,fontData.bytes);
  for(let i=0;i<glyphs.length;i++){
    const char=glyphs[i],geometry=geometryFor(char);
    try{zip.file('glyphs/'+glyphId(char)+'.glb',await glbForGeometry(geometry,char,settings));}
    finally{if(disposeGeometry)geometry.dispose();}
    onProgress(i+1,glyphs.length);
    if(i%4===3)await new Promise(resolve=>setTimeout(resolve,0));
  }
  return zip.generateAsync({type:'blob',compression:'DEFLATE',compressionOptions:{level:5}});
}
export async function exportPackage(options) {
  const name=options.full?'alphabet-vxa-v1.zip':glyphId(options.glyphs[0])+'.vxa.zip';
  download(await buildAlphabetArchive(options),name);
}
async function readManifest(zip) {
  const file=zip.file('manifest.json');
  if(!file)throw Error('Missing manifest.json');
  return JSON.parse(await file.async('string'));
}

async function readMaterial(zip, descriptor) {
  const shader=zip.file(assertSafePath(descriptor.source));
  if(!shader)throw Error('Missing GLSL source');
  const params=descriptor.parameters?zip.file(assertSafePath(descriptor.parameters)):null;
  const [source,parameters]=await Promise.all([
    shader.async('string'),
    params?params.async('string').then(JSON.parse):{}
  ]);
  return {source,parameters};
}

export async function importMaterialArchive(file) {
  const zip=await JSZip.loadAsync(file);
  const manifest=await readManifest(zip);
  if(manifest?.version!==1)throw Error('Use a ShaderLab VXA v1 or VXMAT v1 archive.');
  if(manifest.format==='vxmat'){
    const {source,parameters}=await readMaterial(zip,{
      source:manifest.source??'materials/surface.glsl',
      parameters:manifest.parameters??'materials/parameters.json'
    });
    return {source,settings:{...parameters,...parameters?.temporal},format:'VXMAT'};
  }
  if(manifest.format!=='voxen-alphabet')throw Error('Use a ShaderLab VXA v1 or VXMAT v1 archive.');
  validateManifest(manifest);
  const {source,parameters}=await readMaterial(zip,manifest.material??{source:''});
  const settings={...manifest.settings,...parameters};
  for(const [key,value] of Object.entries({
    baseColor:parameters?.uniforms?.uPrimary,
    scale:parameters?.uniforms?.uScale,
    front:parameters?.faceColors?.front,
    back:parameters?.faceColors?.back,
    side:parameters?.faceColors?.side??parameters?.uniforms?.uSecondary
  })){
    if(value!==undefined)settings[key]=value;
  }
  return {source,settings:{...settings,...parameters?.temporal},format:'VXA'};
}

export async function importPackage(file, loader = new GLTFLoader()) {
  const zip=await JSZip.loadAsync(file);
  const manifest=validateManifest(await readManifest(zip));
  const material=await readMaterial(zip,manifest.material??{source:''});
  const fontFile=manifest.font?.file?zip.file(manifest.font.file):null;
  const geometry=new Map();
  for(const g of manifest.glyphs)if(!zip.file(g.file))throw Error('Missing '+g.file);
  async function readGlyph(char) {
    const id=glyphId(char), file=zip.file('glyphs/'+id+'.glb');
    if(!file)throw Error('Missing glyph '+char);
    return (await loader.parseAsync(await file.async('arraybuffer'), '')).scene;
  }
  async function readGeometry(char) {
    const id=glyphId(char);if(geometry.has(id))return geometry.get(id);
    const scene=await readGlyph(char);
    let mesh;scene.traverse(o=>{if(o.isMesh&&!mesh)mesh=o;});
    if(!mesh)throw Error('GLB has no mesh');
    const result=mesh.geometry.clone();geometry.set(id,result);return result;
  }
  return {manifest,...material,
    font:fontFile?await fontFile.async('arraybuffer'):null,readGeometry,readGlyph};
}
