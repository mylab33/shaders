import * as THREE from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

export const PROFILE_MODES=['Taper','Shadow','Sweep','Stepped','Layered','Fluted','Balloon'];

function bounded(value,min,max) {
  return THREE.MathUtils.clamp(value,min,max);
}

function extrude(shapes,depth,curveSegments,steps=1) {
  return new THREE.ExtrudeGeometry(shapes,{depth,curveSegments,steps,bevelEnabled:false});
}

function layerGeometry(shapes,depth,curveSegments,count,gap) {
  const spacing=depth/(count-gap),thickness=spacing*(1-gap);
  const base=extrude(shapes,thickness,curveSegments);
  const layers=[];
  for(let layer=0;layer<count;layer++)layers.push(base.clone().translate(0,0,layer*spacing));
  const result=mergeGeometries(layers);
  for(const [layer,geometry] of layers.entries()){
    for(const group of geometry.groups){
      result.addGroup(group.start+layer*geometry.getAttribute('position').count,group.count,group.materialIndex);
    }
    geometry.dispose();
  }
  base.dispose();
  return result;
}

function subdividePath(points,maxLength) {
  const result=[];
  for(const [i,start] of points.entries()){
    const end=points[(i+1)%points.length];
    const count=Math.ceil(start.distanceTo(end)/maxLength);
    for(let part=0;part<count;part++)result.push(start.clone().lerp(end,part/count));
  }
  return result;
}

function splitCaps(geometry) {
  const source=geometry.getAttribute('position'),uv=geometry.getAttribute('uv');
  const positions=[],uvs=[],groups=[];
  const capCount=geometry.groups.filter(group=>group.materialIndex===0).reduce((sum,group)=>sum+group.count,0);
  const splits=capCount<=720?2:1;
  function writeTriangle(a,b,c,remaining) {
    if(!remaining){
      for(const point of [a,b,c]){
        positions.push(point[0],point[1],point[2]);
        uvs.push(point[3],point[4]);
      }
      return;
    }
    const midpoint=(first,second)=>first.map((value,index)=>(value+second[index])/2);
    const ab=midpoint(a,b),bc=midpoint(b,c),ca=midpoint(c,a);
    writeTriangle(a,ab,ca,remaining-1);
    writeTriangle(ab,b,bc,remaining-1);
    writeTriangle(ca,bc,c,remaining-1);
    writeTriangle(ab,bc,ca,remaining-1);
  }
  const vertex=i=>[source.getX(i),source.getY(i),source.getZ(i),uv.getX(i),uv.getY(i)];
  for(const group of geometry.groups){
    const start=positions.length/3;
    for(let i=group.start;i<group.start+group.count;i+=3){
      writeTriangle(vertex(i),vertex(i+1),vertex(i+2),group.materialIndex===0?splits:0);
    }
    groups.push({start,count:positions.length/3-start,materialIndex:group.materialIndex});
  }
  geometry.dispose();
  const result=new THREE.BufferGeometry();
  result.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  result.setAttribute('uv',new THREE.Float32BufferAttribute(uvs,2));
  for(const group of groups)result.addGroup(group.start,group.count,group.materialIndex);
  return result;
}

function distanceToContours(x,y,contours) {
  let minimum=Infinity;
  for(const points of contours){
    for(const [i,a] of points.entries()){
      const b=points[(i+1)%points.length],dx=b.x-a.x,dy=b.y-a.y;
      const length=dx*dx+dy*dy;
      const t=length?bounded(((x-a.x)*dx+(y-a.y)*dy)/length,0,1):0;
      minimum=Math.min(minimum,(x-a.x-t*dx)**2+(y-a.y-t*dy)**2);
    }
  }
  return Math.sqrt(minimum);
}

function smoothBalloonNormals(geometry) {
  const p=geometry.getAttribute('position'),n=geometry.getAttribute('normal');
  const sums=new Map(),vertices=[];
  for(let i=0;i<p.count;i++){
    const key=[p.getX(i),p.getY(i),p.getZ(i)].map(value=>Math.round(value*1e6)).join(',');
    if(!sums.has(key))sums.set(key,new THREE.Vector3());
    const sum=sums.get(key);
    sum.x+=n.getX(i);sum.y+=n.getY(i);sum.z+=n.getZ(i);
    vertices.push(sum);
  }
  for(const sum of sums.values())sum.normalize();
  for(const [i,normal] of vertices.entries())n.setXYZ(i,normal.x,normal.y,normal.z);
}

export function buildProfileGeometry(shapes,settings,depth,curveSegments) {
  const mode=settings.extrusion;
  if(mode==='Layered'){
    const count=Math.round(bounded(settings.layerCount,2,12));
    return layerGeometry(shapes,depth,curveSegments,count,bounded(settings.layerGap,5,80)/100);
  }

  const sample=shapes.map(shape=>shape.extractPoints(curveSegments));
  const outline=sample.flatMap(({shape,holes})=>[shape,...holes]);
  const box=new THREE.Box2().setFromPoints(outline.flat());
  const center=box.getCenter(new THREE.Vector2()),size=box.getSize(new THREE.Vector2());
  const diameter=Math.max(size.x,size.y);
  const flutes=Math.round(bounded(settings.fluteCount,4,24));
  const sections=mode==='Fluted'?sample.map(({shape,holes})=>{
    const maxLength=diameter/(flutes*6);
    const section=new THREE.Shape(subdividePath(shape,maxLength));
    section.holes=holes.map(hole=>new THREE.Path(subdividePath(hole,maxLength)));
    return section;
  }):shapes;
  const ledges=Math.round(bounded(settings.stepCount,2,9));
  const steps=mode==='Stepped'?2*ledges-1:mode==='Taper'?Math.min(curveSegments,12):Math.min(curveSegments,16);
  let geometry=extrude(sections,depth,curveSegments,steps);
  if(mode==='Balloon')geometry=splitCaps(geometry);
  const position=geometry.getAttribute('position');
  const tilt = angle => depth*Math.tan(THREE.MathUtils.degToRad(bounded(angle,-80,80)));
  const shadowX=tilt(settings.shadowX),shadowY=tilt(settings.shadowY);
  const sweepAngle=THREE.MathUtils.degToRad(bounded(settings.sweepAngle,-360,360));
  const sweepDistance=bounded(settings.sweepDistance,0,2);
  const sweepX=Math.cos(sweepAngle)*sweepDistance,sweepY=Math.sin(sweepAngle)*sweepDistance;
  const backScale=bounded(settings.taperScale,20,180)/100;
  const taperCurve=bounded(settings.taperCurve,.35,3);
  const stepRatio=1-bounded(settings.stepShrink,2,22)/100;
  const groove=bounded(settings.fluteDepth,1,28)/100;
  const puff=bounded(settings.balloonPuff,5,80)/100;
  const distances=new Map();
  for(let i=0;i<position.count;i++){
    const x=position.getX(i)-center.x,y=position.getY(i)-center.y;
    let z=position.getZ(i);
    const t=bounded(1-z/depth,0,1);
    let scale=1,offsetX=0,offsetY=0;
    switch(mode){
      case 'Taper':
        scale=THREE.MathUtils.lerp(1,backScale,t**taperCurve);
        break;
      case 'Shadow':
        offsetX=shadowX*t;
        offsetY=shadowY*t;
        break;
      case 'Sweep':
        offsetX=sweepX*t*t;
        offsetY=sweepY*t*t;
        break;
      case 'Stepped': {
        const ring=Math.round(t*steps),level=Math.floor(ring/2);
        scale=stepRatio**level;
        // Short ramps keep the step silhouette and give every cross-section a distinct Z.
        const local=ring%2?.9:0;
        z=depth*(1-(level+local)/(ledges-.1));
        break;
      }
      case 'Fluted': {
        const valley=(1-Math.cos(Math.atan2(y,x)*flutes))/2;
        scale=1-groove*valley*Math.sin(Math.PI*t);
        break;
      }
      case 'Balloon': {
        scale=1+puff*(.2*Math.sin(Math.PI*t)-.24);
        if(t<1e-6||t>1-1e-6){
          const point=x+","+y;
          if(!distances.has(point))distances.set(point,distanceToContours(x+center.x,y+center.y,outline));
          const dome=depth*puff*(1-Math.exp(-distances.get(point)/(diameter*.12)));
          z+=t<.5?dome:-dome;
        }
        break;
      }
    }
    position.setXYZ(i,center.x+x*scale+offsetX,center.y+y*scale+offsetY,z);
  }
  geometry.computeVertexNormals();
  if(mode==='Balloon')smoothBalloonNormals(geometry);
  return geometry;
}
