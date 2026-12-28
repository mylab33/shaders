// Bake the stack into one portable material. Channels evaluate earlier layers
// at the requested UV, so no frame history or GPU buffers are required.
const blends={normal:'b.rgb',add:'a.rgb+b.rgb',multiply:'a.rgb*b.rgb',screen:'1.0-(1.0-a.rgb)*(1.0-b.rgb)'};

function isolate(source,index) {
  const prefix='slLayer'+index+'_';
  const code=source.replace(/\/\*[\s\S]*?\*\//g,' ').replace(/\/\/[^\n]*/g,'');
  if (!/\bvec4\s+material\s*\(/.test(code)) throw Error('Layer '+(index+1)+' needs material().');
  // Namespace top-level functions, structs, macros and globals (including
  // mainImage and the converter's global variables). Leave swizzles alone.
  const names=new Set();
  for (const match of code.matchAll(/^\s*#\s*define\s+(\w+)/gm)) names.add(match[1]);
  let depth=0;
  const declarations=code.replace(/^\s*#.*$/gm,'');
  for (const match of declarations.matchAll(/[{}]|(?:^|(?<=[;}]))\s*(?:(?:const|highp|mediump|lowp)\s+)*\w+\s+(\w+)/g)) {
    if (match[0]==='{') depth++;
    else if (match[0]==='}') depth--;
    else if (!depth) names.add(match[1]);
  }
  const isolated=code.replace(/\b[A-Za-z_]\w*\b/g,(word,offset)=>names.has(word) && code[offset-1]!=='.' ? prefix+word : word);
  const sampled=isolated.replace(/\btexture(?:2D)?\s*\(\s*iChannel([01])\s*,/g,(call,n)=>{
    if (Number(n)>=index) throw Error('Layer '+(index+1)+' can only sample earlier layers.');
    return 'slSample'+n+'(';
  });
  if (/\biChannel\w*\b/.test(sampled)) throw Error('Use texture(iChannel0, uv) or texture(iChannel1, uv) on a later layer.');
  return sampled+'\nvec4 slSample'+index+'(vec2 uv){return '+prefix+'material(slStackPosition,uv,slStackTime);}\n';
}

export function composeLayers(layers) {
  if (!layers.length || layers.length>3) throw Error('Choose one to three layers.');
  if (layers.length===1 && layers[0].opacity===100) return layers[0].source;
  let body='vec4 a=vec4(0.0),b; float alpha;\n';
  const code=layers.map(({source,blend,opacity},index)=>{
    if (!Object.hasOwn(blends,blend) || !Number.isInteger(opacity) || opacity<0 || opacity>100)
      throw Error('Invalid layer blend or opacity.');
    body+=`b=slLayer${index}_material(position,uv,time);
b.a=clamp(b.a,0.0,1.0)*${(opacity/100).toFixed(2)};
alpha=b.a+a.a*(1.0-b.a);
a=vec4((a.rgb*a.a*(1.0-b.a)+mix(b.rgb,${blends[blend]},a.a)*b.a)/max(alpha,0.000001),alpha);
`;
    return isolate(source,index);
  }).join('\n');
  return 'vec3 slStackPosition; float slStackTime;\n'+code+'\nvec4 material(vec3 position, vec2 uv, float time){\nslStackPosition=position; slStackTime=time;\n'+body+'return a;\n}';
}
