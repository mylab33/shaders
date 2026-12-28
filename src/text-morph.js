import * as THREE from 'three';
import {glyphShapes} from './geometry.js?v=edges1';
import {DEFAULT_SETTINGS} from './format.js?v=edges1';

// Use the fitted glyphs, including their kerning and spaces. Ignore the current
// playback scale so a seek or export during an entrance gives the same result.
function outlines({object,font,text,textFit}) {
  const chars = [...object.text].filter(c=>c.trim());
  const segments = Math.max(4,object.geometry?.segments ?? DEFAULT_SETTINGS.segments);
  const fit = new THREE.Vector3(...textFit);
  return text.children.map((mesh,i)=>{
    const {shapes} = glyphShapes(font,chars[i]);
    const raw = shapes.map(shape=>[shape,...shape.holes].map(path=>path.getPoints(segments)));
    const bounds = new THREE.Box2().setFromPoints(raw.flat(2));
    if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
    const box = mesh.geometry.boundingBox;
    const min = box.min.clone().add(mesh.position).multiply(fit);
    const size = box.getSize(new THREE.Vector3()).multiply(fit);
    return raw.map(rings=>rings.map((points,hole)=>{
      const ring = [];
      for (const point of points) {
        const {x,y} = bounds.getParameter(point,new THREE.Vector2());
        const p = new THREE.Vector2(min.x+x*size.x,min.y+y*size.y);
        if (!ring.length || !p.equals(ring.at(-1))) ring.push(p);
      }
      if (ring.length>1 && ring[0].equals(ring.at(-1))) ring.pop();
      if (THREE.ShapeUtils.isClockWise(ring) !== Boolean(hole)) ring.reverse();
      return {ring,z:min.z,depth:size.z};
    })).filter(rings=>rings[0].ring.length>=3);
  });
}

// Parameterize both paths by distance, keeping every original corner. Align
// the seam by comparing normalized outlines, independent of the font's origin.
function perimeter(points) {
  const lengths = [0];
  points.forEach((p,i)=>lengths.push(lengths[i]+p.distanceTo(points[(i+1)%points.length])));
  const stops = lengths.map(n=>n/lengths.at(-1));
  function at(t) {
    t -= Math.floor(t);
    let lo=0, hi=points.length;
    while (hi-lo>1) {
      const mid=(lo+hi)>>1;
      if (stops[mid]<=t) lo=mid;
      else hi=mid;
    }
    return points[lo].clone().lerp(points[hi%points.length],(t-stops[lo])/(stops[hi]-stops[lo]));
  }
  const box = new THREE.Box2().setFromPoints(points);
  const samples = Array.from({length:48},(_,i)=>box.getParameter(at(i/48),new THREE.Vector2()));
  return {at,stops,samples};
}

function match(a,b) {
  const left=perimeter(a), right=perimeter(b);
  let offset=0, best=Infinity;
  for (let k=0;k<48;k++) {
    let cost=0;
    for (let i=0;i<48;i++) cost+=left.samples[i].distanceToSquared(right.samples[(i+k)%48]);
    if (cost<best) { best=cost; offset=k/48; }
  }
  const stops=[...left.stops,...right.stops.map(t=>(t-offset+1)%1)].sort((x,y)=>x-y);
  return stops.filter((t,i)=>t<1-1e-8 && (!i || t-stops[i-1]>1e-8))
    .map(t=>[left.at(t),right.at(t+offset)]);
}

// Spread extra letters through the word. Unmatched contours grow from or
// contract to one point, including dots, accents and letter counters.
function distribute(items,count) {
  const slots = new Map();
  items.forEach((item,i)=>slots.set(Math.floor((i+.5)*count/items.length),item));
  return slots;
}

// Collapse a missing letter between its fitted neighbors, and a missing
// counter inside its parent stroke (the bounding-box center may be a hole).
function anchor(slots,index,count,width,shape) {
  if (shape) {
    const contours=shape.map(p=>p.ring.slice());
    const faces=THREE.ShapeUtils.triangulateShape(contours[0],contours.slice(1));
    const points=contours.flat();
    const center=new THREE.Box2().setFromPoints(contours[0]).getCenter(new THREE.Vector2());
    let best=center, area=0;
    for (const [i,j,k] of faces) {
      const triangle=[points[i],points[j],points[k]];
      const size=Math.abs(THREE.ShapeUtils.area(triangle));
      if (size>area) {
        area=size;
        best=points[i].clone().add(points[j]).add(points[k]).multiplyScalar(1/3);
      }
    }
    return best;
  }
  let l=index-1, r=index+1;
  while (l>=0 && !slots.has(l)) l--;
  while (r<count && !slots.has(r)) r++;
  const edge=(slot,side)=>new THREE.Box2().setFromPoints(slots.get(slot).flatMap(s=>s[0].ring))[side].x;
  const x1=l<0 ? -width/2 : edge(l,'max');
  const x2=r===count ? width/2 : edge(r,'min');
  return new THREE.Vector2(THREE.MathUtils.lerp(x1,x2,(index-l)/(r-l)),0);
}

function textProfile(entry,target) {
  const a=outlines(entry), b=outlines(target);
  const count=Math.max(a.length,b.length);
  const left=distribute(a,count), right=distribute(b,count);
  const positions=[[],[]], normals=[[],[]], walls=[], parts=[];
  const solid=[entry,target].some(e=>(e.object.geometry?.extrusion ?? DEFAULT_SETTINGS.extrusion)!=='Flat');
  const stride=solid ? 4 : 1;
  for (let i=0;i<count;i++) {
    const first=left.get(i) ?? [], last=right.get(i) ?? [];
    for (let j=0;j<Math.max(first.length,last.length);j++) {
      const shapeA=first[j] ?? [], shapeB=last[j] ?? [];
      const rings=[];
      for (let h=0;h<Math.max(shapeA.length,shapeB.length);h++) {
        const x=shapeA[h], y=shapeB[h];
        let pairs;
        if (x && y) pairs=match(x.ring,y.ring);
        else if (x) {
          const end=anchor(right,i,count,target.object.dimensions[0],last[j] ?? last[0]);
          pairs=x.ring.map(p=>[p,end]);
        } else {
          const start=anchor(left,i,count,entry.object.dimensions[0],first[j] ?? first[0]);
          pairs=y.ring.map(p=>[start,p]);
        }
        const start=positions[0].length/3;
        rings.push({start,pairs});
        pairs.forEach((pair,k)=>{
          const index=start+stride*k, next=start+stride*((k+1)%pairs.length);
          for (const side of [0,1]) {
            const p=pair[side], profile=side ? y ?? shapeB[0] : x ?? shapeA[0];
            const z=profile?.z ?? 0, front=z+(profile?.depth ?? 0);
            positions[side].push(p.x,p.y,front);
            normals[side].push(0,0,1);
            if (!solid) continue;
            const s=(side ? y : x) ? side : 1-side;
            const tangent=pairs[(k+1)%pairs.length][s].clone().sub(pairs[(k+pairs.length-1)%pairs.length][s]).normalize();
            positions[side].push(p.x,p.y,z,p.x,p.y,front,p.x,p.y,z);
            normals[side].push(0,0,-1,tangent.y,-tangent.x,0,tangent.y,-tangent.x,0);
          }
          if (solid) walls.push(index+2,index+3,next+2,next+2,index+3,next+3);
        });
      }
      parts.push(rings);
    }
  }
  return {positions,normals,walls,parts,stride};
}

// Re-triangulate the moving outlines. A fixed set of triangles can cover a
// new hole or cut across a concave stroke even when every vertex is correct.
function surfaces({parts,stride,walls},t) {
  const front=[], back=[];
  for (const rings of parts) {
    const contours=rings.map(({start,pairs})=>{
      const points=pairs.map(([a,b],k)=>{
        const p=a.clone().lerp(b,t);
        p.index=start+k*stride;
        return p;
      });
      return Math.abs(THREE.ShapeUtils.area(points))>1e-14 ? points : [];
    });
    if (!contours[0].length) continue;
    const faces=THREE.ShapeUtils.triangulateShape(contours[0],contours.slice(1).filter(r=>r.length));
    const vertices=contours.flat();
    for (const face of faces) {
      const [a,b,c]=face.map(i=>vertices[i].index);
      front.push(a,b,c);
      if (stride>1) back.push(c+1,b+1,a+1);
    }
  }
  return [front,back,walls];
}

function colors(object) {
  const style={...DEFAULT_SETTINGS,...object.geometry};
  return [object.shader?.baseColor ?? style.front,style.back,object.shader?.side ?? style.side]
    .map(c=>new THREE.Color(c));
}

export function textMorphMesh(entry,target) {
  const {positions,normals,...profile}=textProfile(entry,target);
  const geometry=new THREE.BufferGeometry();
  for (const [name,values] of [['position',positions],['normal',normals]]) {
    geometry.setAttribute(name,new THREE.Float32BufferAttribute(values[0],3));
    geometry.morphAttributes[name]=[new THREE.Float32BufferAttribute(values[1],3)];
  }
  const from=colors(entry.object), to=colors(target.object);
  const materials=from.slice(0,profile.stride===1 ? 1 : 3).map(color=>
    new THREE.MeshStandardMaterial({color,side:THREE.DoubleSide}));
  const mesh=new THREE.Mesh(geometry,materials);
  // Keep the index allocation stable while scrubbing. A polygon with h holes
  // has n + 2h - 2 triangles at most.
  const limit=geometry.attributes.position.count/profile.stride + 2*profile.parts.reduce((n,r)=>n+r.length,0);
  geometry.setIndex(new THREE.Uint32BufferAttribute(new Uint32Array(limit*6+profile.walls.length),1));
  let previous;
  mesh.setOutline = t=>{
    if (t===previous) return;
    previous=t;
    geometry.clearGroups();
    let offset=0;
    surfaces(profile,t).forEach((indices,face)=>{
      if (!indices.length) return;
      geometry.index.array.set(indices,offset);
      geometry.addGroup(offset,indices.length,face);
      offset+=indices.length;
    });
    geometry.setDrawRange(0,offset);
    geometry.index.needsUpdate=true;
  };
  mesh.setTextWeight = t=>{
    materials.forEach((m,i)=>m.color.copy(from[i]).lerp(to[i],t));
  };
  mesh.setOutline(0);
  return mesh;
}
