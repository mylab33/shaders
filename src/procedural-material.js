import {temporalSample} from './temporal.js?v=speed1';

export const extensionName = 'VOXEN_procedural_material';

export function describeMaterial(material,source,playback,index,count,char) {
  const u = material.uniforms;
  material.userData.procedural = {version:1,source,primary:u.uPrimary.value.toArray(),
    secondary:u.uSecondary.value.toArray(),tint:u.uFaceTint.value.toArray(),scale:u.uScale.value,
    speed:playback.speed,duration:playback.duration,
    offset:temporalSample(0,playback,index,count,char.codePointAt(0)).time};
}

function valid(p) {
  const rgb = c => Array.isArray(c) && c.length === 3 && c.every(v => Number.isFinite(v) && v>=0 && v<=1);
  return p?.version === 1 && typeof p.source === 'string' && p.source.length>0 && p.source.length<=262144 &&
    [p.primary,p.secondary,p.tint].every(rgb) && Number.isFinite(p.scale) && p.scale>0 && p.scale<=100 &&
    Number.isFinite(p.duration) && p.duration>=.1 && p.duration<=600 &&
    Number.isFinite(p.speed) && p.speed>=0 && p.speed<=3 &&
    Number.isFinite(p.offset) && p.offset>=0 && p.offset<=p.duration;
}

export function restoreMaterials(root, overrides, checkShader, makeMaterial) {
  const sources = [], cache = new Map(), checked = new Set();
  const restore = previous => {
    const p = previous.userData.gltfExtensions?.[extensionName];
    if (!valid(p)) return previous;
    if (cache.has(previous)) return cache.get(previous);
    let index = sources.indexOf(p.source);
    if (index < 0) index = sources.push(p.source)-1;
    const source = overrides?.[index] ?? p.source;
    if (!checked.has(source)) { checkShader(source); checked.add(source); }
    const material = makeMaterial(source,{scale:p.scale,baseColor:'#ffffff',side:'#ffffff',front:'#ffffff'},0);
    const u = material.uniforms;
    u.uPrimary.value.fromArray(p.primary);
    u.uSecondary.value.fromArray(p.secondary);
    u.uFaceTint.value.fromArray(p.tint);
    material.userData.procedural = {...p,source};
    cache.set(previous,material);
    return material;
  };
  root.traverse(node => {
    if (node.material) node.material = Array.isArray(node.material) ? node.material.map(restore) : restore(node.material);
  });
  for (const previous of cache.keys()) previous.dispose();
  return {sources, animate(time) {
    for (const material of cache.values()) {
      const p = material.userData.procedural, u = material.uniforms;
      const t = p.speed ? (time*p.speed+p.offset)%p.duration : 0;
      u.iTime.value = u.u_time.value = t;
      u.u_phase.value = t/p.duration;
    }
  }};
}
