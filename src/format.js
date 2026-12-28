
export const BASE_GLYPHS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
export const EXTRA_GLYPHS = 'ÀÂÄÇÉÈÊËÎÏÔÖÙÛÜŸÆŒàâäçéèêëîïôöùûüÿæœ';
export const PUNCTUATION = '!?.,:;()[]{}+-=*/&@#%€$\'"';
export const NEUTRAL_MATERIAL = 'vec4 material(vec3 position, vec2 uv, float time) {\n  return vec4(uPrimary, 1.0);\n}';
export const DEFAULT_SETTINGS = Object.freeze({
  family:'Roboto', weight:'400', italic:false, extras:false, punctuation:false,
  extrusion:'Flat', depth:.1, bevel:.04, radius:.06, segments:8, twist:90,
  taperScale:60, taperCurve:1, sweepDistance:.24, sweepAngle:0, shadowX:25, shadowY:-25, stepCount:4, stepShrink:12,
  layerCount:5, layerGap:45, fluteCount:14, fluteDepth:14, balloonPuff:60,
  baseColor:'#bcbcbc', palette:'Neutral', style:'Neutral', scale:1, animation:'None', speed:0,duration:8,loop:true,phaseMode:'Synchronized',phaseSpread:1,
  front:'#bcbcbc', back:'#888888', side:'#777777'
});
export function characters(extras=false, punctuation=false, custom='') {
  return [...new Set(Array.from(BASE_GLYPHS+(extras?EXTRA_GLYPHS:'')+
    (punctuation?PUNCTUATION:'')+custom).filter(c=>c.trim().length>0))];
}
export function glyphId(char) {
  if (Array.from(char).length !== 1) throw Error('Expected one Unicode code point');
  return 'U'+char.codePointAt(0).toString(16).toUpperCase().padStart(4,'0');
}
export function assertSafePath(path) {
  if (typeof path!=='string'||path.startsWith('/')||path.includes('\\')||
      path.split('/').some(s=>!s||s==='.'||s==='..')) throw Error('Invalid archive path');
  return path;
}
export function validateManifest(m) {
  if (!m||m.format!=='voxen-alphabet'||m.version!==1||!Array.isArray(m.glyphs)||m.glyphs.length>512)
    throw Error('Unsupported alphabet package');
  const ids=new Set();
  for(const g of m.glyphs) {
    if (!g||Array.from(g.character||'').length!==1||g.id!==glyphId(g.character)||
        g.file!=='glyphs/'+g.id+'.glb'||ids.has(g.id)) throw Error('Invalid glyph entry');
    ids.add(g.id);assertSafePath(g.file);
  }
  if(m.font?.file)assertSafePath(m.font.file);
  return m;
}
export function makeManifest(glyphs, settings, fontName, fontPath=null) {
  return {
    format:'voxen-alphabet', version:1, units:'meters', coordinateSystem:'glTF Y-up',
    material:{source:'materials/surface.glsl',parameters:'materials/parameters.json',
      contract:'voxen-material/v1', fallback:'GLB PBR baseColor'},
    font:{name:fontName,file:fontPath},
    settings:{...settings},
    glyphs:glyphs.map(character=>({id:glyphId(character),character,
      codepoint:character.codePointAt(0),file:'glyphs/'+glyphId(character)+'.glb'}))
  };
}
