import * as THREE from 'three';

const VERTEX='out vec2 vUv; out vec3 vPosition; out vec3 vNormal; void main(){vNormal=normalize(normalMatrix*normal);vUv=uv;vPosition=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}';
export function fragment(code){
 return 'precision highp float;\n'+
 'in vec2 vUv;\nin vec3 vPosition;\nin vec3 vNormal;\nuniform float uAmbient;\nuniform float uLighting;\nuniform float iTime;\n'+
 'uniform float u_time;\nuniform float u_phase;\n'+
 'uniform vec3 uPrimary;\nuniform vec3 uSecondary;\nuniform float uScale;\n'+
 'uniform vec3 uFaceTint;\nout vec4 outColor;\n'+code+
 '\nvoid main(){vec4 c=material(vPosition,vUv,u_time);vec3 n=normalize(vNormal)*(gl_FrontFacing?1.0:-1.0);float l=uAmbient+0.32*max(dot(n,normalize(vec3(0.5,0.8,1.0))),0.0)+0.18*max(dot(n,normalize(vec3(-0.8,0.2,0.5))),0.0);outColor=vec4(c.rgb*mix(1.0,l,uLighting),c.a);}\n';
}

export function makeMaterial(code, configuration, index, edges=false){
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
