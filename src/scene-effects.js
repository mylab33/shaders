import * as THREE from 'three';

export const smokeAtlasURL=new URL('./assets/smoke.png',import.meta.url);
let smokeTexture;
export const particleExtension = 'VOXEN_particle_effect';
export function defaultEffect(type) {
  return {version:1,type,color:type==='snow'?'#dbedff':'#c5c8d0',size:type==='snow'?.045:.24,
    density:type==='snow'?100:36,speed:1,seed:crypto.getRandomValues(new Uint32Array(1))[0]};
}
export function validEffect(e) {
  return e?.version===1 && ['snow','smoke'].includes(e.type) && /^#[0-9a-f]{6}$/i.test(e.color) &&
    Number.isFinite(e.size) && e.size>=.005 && e.size<=2 && Number.isInteger(e.density) && e.density>=1 && e.density<=512 &&
    Number.isFinite(e.speed) && e.speed>=0 && e.speed<=5 && Number.isInteger(e.seed) && e.seed>=0 && e.seed<=0xffffffff;
}

// LCG and attribute order are shared with Voxen. No per-frame CPU particle updates.
function geometry(effect) {
  let state=effect.seed;
  const random=()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return (state>>>8)/16777216;};
  const pos=[], centers=[], attributes=[], indices=[];
  for(let i=0;i<effect.density;i++){
    const center=[random()-.5,random()-.5,random()-.5], phase=random()*Math.PI*2, radius=effect.size*(.35+.3*random());
    for(const [x,y] of [[-1,-1],[1,-1],[1,1],[-1,1]]){
      pos.push(center[0]+x*radius,center[1]+y*radius,center[2]); centers.push(...center);
      attributes.push(phase,x,y,radius);
    }
    const n=i*4; indices.push(n,n+1,n+2,n,n+2,n+3);
  }
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  g.setAttribute('center',new THREE.Float32BufferAttribute(centers,3));
  g.setAttribute('particle',new THREE.Float32BufferAttribute(attributes,4));
  g.setIndex(indices);
  return g;
}

// WebGL counterparts of openbrush_snow and openbrush_smoke.
const vertex=`
attribute vec3 center; attribute vec4 particle;
uniform float clock; varying vec2 disk; varying float seed;
void main(){
  float phase=particle.x, radius=particle.w, angle=phase;
  vec3 c=center;
  disk=particle.yz;
  seed=fract(sin(dot(c,vec3(17.71,61.37,29.83)))*43758.5453);
#ifdef SNOW
  float fall=mod(clock*.22+phase*.159,3.+mod(phase,2.));
  c+=vec3(sin(clock*.9+phase)*.045,-fall*.18,cos(clock*.7+phase)*.04);
  angle+=clock*.65;
#else
  float t=clock*.30+seed*6.2831853;
  vec3 p=c*2.4;
  c+=.035*vec3(-sin(p.z+t)-cos(p.y+t),-sin(p.x+t)-cos(p.z+t),-sin(p.y+t)-cos(p.x+t));
  radius*=.82+.18*sin(t*.65+seed*9.);
#endif
  vec2 corner=mat2(cos(angle),sin(angle),-sin(angle),cos(angle))*disk;
  vec4 view=modelViewMatrix*vec4(c,1.);
  view.xy+=corner*radius*vec2(length(modelMatrix[0].xyz),length(modelMatrix[1].xyz));
  gl_Position=projectionMatrix*view;
}`;
const fragment=`
uniform sampler2D atlas; uniform vec3 tint; varying vec2 disk; varying float seed;
void main(){
#ifdef SNOW
  float r=length(disk); if(r>1.35)discard;
  float a=atan(disk.y,disk.x), body=exp(-28.*r*r);
  float crystal=pow(abs(cos(a*3.)),18.)*(1.-smoothstep(.38,.98,r))+
    pow(abs(cos(a*6.+.36)),28.)*.24*(1.-smoothstep(.25,.85,r));
  gl_FragColor=vec4(mix(tint,vec3(.89,.96,1.),.62+body*.3),clamp((body+crystal*.72+.18*exp(-5.5*r*r))*.85,0.,.92));
#else
  vec2 uv=vec2(disk.x,-disk.y);
  float r=dot(uv,uv);
  float opacity=texture2D(atlas,uv*.5+.5).a;
  float wisps=.78+.15*sin(uv.x*11.+uv.y*6.+seed*13.)+.07*sin(uv.y*19.-uv.x*8.+seed*31.);
  float alpha=opacity*clamp(wisps,.52,1.)*(1.-smoothstep(.68,1.5,r));
  if(alpha<.003)discard;
  gl_FragColor=vec4(tint,alpha);
#endif
#include <colorspace_fragment>
}`;
export function makeParticles(effect) {
  const material=new THREE.ShaderMaterial({vertexShader:vertex,fragmentShader:fragment,defines:effect.type==='snow'?{SNOW:1}:{},
    transparent:true,depthWrite:false,side:THREE.DoubleSide,uniforms:{clock:{value:0},tint:{value:new THREE.Color(effect.color)}}});
  if (effect.type==='smoke' && typeof document!=='undefined') {
    smokeTexture ??= new THREE.TextureLoader().load(smokeAtlasURL.href);
    smokeTexture.flipY=false;
    material.uniforms.atlas={value:smokeTexture};
  }
  const mesh=new THREE.Mesh(geometry(effect),material);
  mesh.frustumCulled=false;
  mesh.userData.particlePreview=true;
  return mesh;
}
export function effectNode(effect) {
  const node=new THREE.Group();
  node.name=effect.type;
  node.userData.gltfExtensions={[particleExtension]:effect};
  node.add(makeParticles(effect));
  return node;
}
export function restoreEffects(scene) {
  const nodes=[];
  scene.traverse(node=>{if(validEffect(node.userData.gltfExtensions?.[particleExtension])) nodes.push(node);});
  return nodes.map(node=>{
    const effect=node.userData.gltfExtensions[particleExtension], mesh=makeParticles(effect);
    node.add(mesh);
    return {mesh,effect};
  });
}
