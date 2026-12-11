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
function isZip(bytes) {
  const header = ArrayBuffer.isView(bytes)
    ? new Uint8Array(bytes.buffer, bytes.byteOffset, Math.min(bytes.byteLength, 4))
    : new Uint8Array(bytes, 0, Math.min(bytes.byteLength, 4));
  return header[0] === 0x50 && header[1] === 0x4b &&
    ((header[2] === 3 && header[3] === 4) || (header[2] === 5 && header[3] === 6));
}

export async function readZip(bytes, expected) {
  if (!isZip(bytes)) throw Error('Choose ' + expected + '. The selected file is not a ZIP archive.');
  try {
    return await JSZip.loadAsync(bytes);
  } catch {
    throw Error('The ZIP archive is incomplete, damaged, or unsupported. Choose a complete copy of ' + expected + '.');
  }
}

export async function readMaterialFile(file) {
  const header = await file.slice(0, 4).arrayBuffer();
  if (isZip(header) || /\.(?:zip|vxa|vxmat)$/i.test(file.name)) {
    return importMaterialArchive(await file.arrayBuffer());
  }
  if (file.size > 2 * 1024 * 1024) throw Error('GLSL source limited to 2 MB.');
  const bytes = await file.arrayBuffer();
  let source;
  try {
    source = new TextDecoder('utf-8', {fatal:true}).decode(bytes);
  } catch {
    throw Error('Choose a GLSL text file or a ShaderLab VXA or VXMAT ZIP.');
  }
  if (source.includes('\0')) throw Error('Choose a GLSL text file or a ShaderLab VXA or VXMAT ZIP.');
  return {source, settings:{}};
}

const MAX_FONT_BYTES = 16 * 1024 * 1024;
const FONT_SIZE_ERROR = 'Font files are limited to 16 MB.';

export async function readFontFile(file) {
  if (file.size > MAX_FONT_BYTES) throw Error(FONT_SIZE_ERROR);
  const bytes = await file.arrayBuffer();
  if (!isZip(bytes) && !/\.zip$/i.test(file.name)) return {bytes, name:file.name};

  const zip = await readZip(bytes, 'a ZIP containing a font');
  const fonts = Object.values(zip.files)
    .filter(entry => !entry.dir && !entry.name.startsWith('__MACOSX/') &&
      /\.(?:ttf|otf|woff)$/i.test(entry.name) && !entry.name.split('/').at(-1).startsWith('._'));
  const regular = fonts.find(entry => /(?:^|[-_ ])regular\.(?:ttf|otf|woff)$/i.test(entry.name.split('/').at(-1)));
  const font = regular ?? fonts.find(entry => !/italic|oblique/i.test(entry.name.split('/').at(-1))) ?? fonts[0];
  if (!font) throw Error('The ZIP must contain a TTF, OTF, or WOFF font.');

  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    const stream = font.internalStream('uint8array');
    stream.on('data', chunk => {
      size += chunk.length;
      if (size > MAX_FONT_BYTES) {
        stream.pause();
        reject(Error(FONT_SIZE_ERROR));
      } else {
        chunks.push(chunk);
      }
    }).on('error', () => reject(Error('The font could not be read from the ZIP.')))
      .on('end', () => {
        const name = font.name.split('/').at(-1);
        new Blob(chunks).arrayBuffer().then(bytes => resolve({bytes, name}), reject);
      }).resume();
  });
}

async function readManifest(zip, expected) {
  const file=zip.file('manifest.json');
  if(!file)throw Error('Missing manifest.json. Choose '+expected+'.');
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
  const expected='a ShaderLab VXA or VXMAT ZIP';
  const zip=await readZip(file, expected);
  const manifest=await readManifest(zip, expected);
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
  const bytes=file instanceof Blob?await file.arrayBuffer():file;
  const expected='a ShaderLab alphabet VXA ZIP';
  const zip=await readZip(bytes, expected);
  const descriptor=await readManifest(zip, expected);
  if(descriptor?.format!=='voxen-alphabet')throw Error('Choose an alphabet ZIP exported from ShaderLab with Export Full.');
  const manifest=validateManifest(descriptor);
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
