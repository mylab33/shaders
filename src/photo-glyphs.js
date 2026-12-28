import opentype from 'opentype.js';

export const PHOTO_FONT_NAME = 'Street Lettering.otf';
const EM = 1000;

function distance(a, b) {
  return Math.hypot(a[0] - b[0], a[1] - b[1]);
}

function turn(a, b, c) {
  return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
}

// Map the output rectangle to the selected source quadrilateral.
export function rectifyPhoto(image, corners, maxEdge = 1100) {
  const [a, b, c, d] = corners;
  if (corners.some((point, i) => turn(point, corners[(i + 1) % 4], corners[(i + 2) % 4]) <= 4)) {
    throw Error('Place the photo corners clockwise around the lettering.');
  }
  const width = Math.max(distance(a, b), distance(d, c));
  const height = Math.max(distance(a, d), distance(b, c));
  const scale = Math.min(1, maxEdge / Math.max(width, height));
  const w = Math.max(2, Math.round(width * scale));
  const h = Math.max(2, Math.round(height * scale));
  const [dx1, dx2] = [b[0] - c[0], d[0] - c[0]];
  const [dy1, dy2] = [b[1] - c[1], d[1] - c[1]];
  const dx3 = a[0] - b[0] + c[0] - d[0];
  const dy3 = a[1] - b[1] + c[1] - d[1];
  const determinant = dx1 * dy2 - dx2 * dy1;
  const g = (dx3 * dy2 - dx2 * dy3) / determinant;
  const k = (dx1 * dy3 - dx3 * dy1) / determinant;
  const output = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    const v = y / (h - 1);
    for (let x = 0; x < w; x++) {
      const u = x / (w - 1);
      const denominator = g * u + k * v + 1;
      const sx = Math.min(image.width - 1, Math.max(0, ((b[0]*(1+g)-a[0])*u + (d[0]*(1+k)-a[0])*v + a[0]) / denominator));
      const sy = Math.min(image.height - 1, Math.max(0, ((b[1]*(1+g)-a[1])*u + (d[1]*(1+k)-a[1])*v + a[1]) / denominator));
      const ix = Math.floor(sx), iy = Math.floor(sy);
      const fx = sx - ix, fy = sy - iy;
      const top = (iy * image.width + ix) * 4;
      const right = ix + 1 < image.width ? 4 : 0;
      const down = iy + 1 < image.height ? image.width * 4 : 0;
      const target = (y * w + x) * 4;
      for (let channel = 0; channel < 3; channel++) {
        const pixel = top + channel;
        const upper = image.data[pixel] * (1 - fx) + image.data[pixel + right] * fx;
        const lower = image.data[pixel + down] * (1 - fx) + image.data[pixel + down + right] * fx;
        output[target + channel] = upper * (1 - fy) + lower * fy;
      }
      output[target + 3] = 255;
    }
  }
  return {width:w, height:h, data:output};
}

function area(points) {
  return points.reduce((sum, [x,y], i) => {
    const [nx,ny] = points[(i + 1) % points.length];
    return sum + x * ny - y * nx;
  }, 0) / 2;
}

function contains(points, [x,y]) {
  let inside = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const [ax,ay] = points[j], [bx,by] = points[i];
    if ((ay > y) !== (by > y) && x < ax + (bx - ax) * (y - ay) / (by - ay)) inside = !inside;
  }
  return inside;
}

function simplify(points, tolerance) {
  if (points.length < 3) return points;
  const first = points[0], last = points.at(-1);
  const dx = last[0] - first[0], dy = last[1] - first[1];
  const length = dx * dx + dy * dy;
  let maximum = tolerance, split = 0;
  for (let i = 1; i < points.length - 1; i++) {
    const [x,y] = points[i];
    const t = length ? Math.max(0, Math.min(1, ((x-first[0])*dx + (y-first[1])*dy) / length)) : 0;
    const deviation = distance(points[i], [first[0]+t*dx, first[1]+t*dy]);
    if (deviation > maximum) { maximum = deviation; split = i; }
  }
  if (!split) return [first, last];
  return [...simplify(points.slice(0, split + 1), tolerance).slice(0,-1), ...simplify(points.slice(split), tolerance)];
}

function glyphMetrics(character) {
  if (/^[acemnorsuvwxz]$/.test(character)) return [480,0];
  if (/^[gpqy]$/.test(character)) return [680,-200];
  if (character === 'j') return [880,-200];
  if (/^[.,:`'’·-]$/.test(character)) {
    const metrics = {'.':[115,0], ',':[190,-75], ':':[450,0], '-':[85,290], '·':[115,290]};
    return metrics[character] || [190,500];
  }
  return [700,0];
}

export function traceGlyph(image, character, {threshold = 128, light = false, tolerance = 1} = {}) {
  const {data, width, height} = image;
  const mask = new Uint8Array(width * height);
  for (let i = 0; i < mask.length; i++) {
    const value = .2126 * data[i * 4] + .7152 * data[i * 4 + 1] + .0722 * data[i * 4 + 2];
    mask[i] = light ? Number(value >= threshold) : Number(value <= threshold);
  }
  const stride = width + 1;
  const edges = new Map();
  let border = 0;
  function add(start, end, direction) {
    if (!edges.has(start)) edges.set(start, []);
    edges.get(start).push({end,direction});
  }
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      if (!mask[i]) continue;
      if (!x || !y || x === width - 1 || y === height - 1) border++;
      const start = y * stride + x;
      if (!y || !mask[i-width]) add(start,start+1,0);
      if (x === width-1 || !mask[i+1]) add(start+1,start+stride+1,1);
      if (y === height-1 || !mask[i+width]) add(start+stride+1,start+stride,2);
      if (!x || !mask[i-1]) add(start+stride,start,3);
    }
  }
  if (border > (width + height) * .65) throw Error('The mask includes too much background. Adjust the crop, threshold or polarity.');
  const contours = [];
  while (edges.size) {
    const start = edges.keys().next().value;
    let current = start, direction, closed = false;
    const points = [];
    do {
      const options = edges.get(current);
      if (!options) break;
      // Turn right at diagonal contacts so separate pixels stay separate.
      const preferred = direction === undefined ? -1 : options.findIndex(edge => edge.direction === (direction + 1) % 4);
      const [edge] = options.splice(Math.max(0, preferred), 1);
      if (!options.length) edges.delete(current);
      points.push([current % stride, Math.floor(current / stride)]);
      current = edge.end;
      direction = edge.direction;
      closed = current === start;
    } while (!closed);
    if (!closed || Math.abs(area(points)) < Math.max(3,width*height*.00065)) continue;
    const middle = Math.floor(points.length / 2);
    const reduced = [...simplify(points.slice(0,middle+1),tolerance).slice(0,-1),
      ...simplify([...points.slice(middle),points[0]],tolerance).slice(0,-1)];
    if (reduced.length > 2 && Math.abs(area(reduced)) > 1) contours.push(reduced);
  }
  if (!contours.length) throw Error('No glyph found. Adjust the threshold or crop.');
  if (contours.length > 24) throw Error('Too many contours. Tighten the crop or increase smoothing.');
  const points = contours.flat();
  const minX = Math.min(...points.map(p=>p[0])), maxX = Math.max(...points.map(p=>p[0]));
  const minY = Math.min(...points.map(p=>p[1])), maxY = Math.max(...points.map(p=>p[1]));
  const [glyphHeight, baseline] = glyphMetrics(character);
  const scale = Math.min(glyphHeight / (maxY - minY), 1580 / (maxX - minX));
  return {source:'captured', advance:Math.round((maxX - minX) * scale + 90),
    contours:contours.map(contour=>contour.map(([x,y])=>[Math.round((x-minX)*scale+45),Math.round((maxY-y)*scale+baseline)]))};
}

export function generatedGlyph(raw, character) {
  if (!raw || !Number.isInteger(raw.advance) || raw.advance < 100 || raw.advance > 1800 ||
      !Array.isArray(raw.contours) || !raw.contours.length || raw.contours.length > 16) {
    throw Error('Invalid generated outline for '+character);
  }
  for (const contour of raw.contours) {
    if (!Array.isArray(contour) || contour.length < 3 || contour.length > 160 ||
        contour.some(point=>!Array.isArray(point) || point.length!==2 ||
          !point.every(Number.isInteger) || point[0]<-100 || point[0]>1800 || point[1]<-400 || point[1]>1100) ||
        new Set(contour.map(point=>point.join(','))).size!==contour.length || Math.abs(area(contour))<40) {
      throw Error('Invalid generated contour for '+character);
    }
  }
  return {source:'generated', advance:raw.advance, contours:raw.contours};
}

export function outlineFont(outlines) {
  const glyphs = [new opentype.Glyph({name:'.notdef', advanceWidth:500, path:new opentype.Path()}),
    new opentype.Glyph({name:'space',unicode:32,advanceWidth:330,path:new opentype.Path()})];
  for (const [character, glyph] of Object.entries(outlines)) {
    const path = new opentype.Path();
    const contours = [...glyph.contours].sort((a,b)=>Math.abs(area(b))-Math.abs(area(a)));
    for (const [index, contour] of contours.entries()) {
      const depth = contours.slice(0,index).filter(other=>contains(other,contour[0])).length;
      const points = (area(contour) < 0) === (depth % 2 === 0) ? contour : [...contour].reverse();
      path.moveTo(...points[0]);
      for (const point of points.slice(1)) path.lineTo(...point);
      path.close();
    }
    glyphs.push(new opentype.Glyph({name:'uni'+character.codePointAt(0).toString(16), unicode:character.codePointAt(0),
      advanceWidth:glyph.advance, path}));
  }
  const font = new opentype.Font({familyName:'Street Lettering', styleName:'Regular',
    unitsPerEm:EM, ascender:1100, descender:-400, glyphs});
  return {font, name:PHOTO_FONT_NAME};
}

function letteringThreshold({data}) {
  const counts=new Uint32Array(256);
  let total=0;
  for(let i=0;i<data.length;i+=4){
    const gray=Math.round(.2126*data[i]+.7152*data[i+1]+.0722*data[i+2]);
    counts[gray]++;
    total+=gray;
  }
  const pixels=data.length/4;
  let count=0, sum=0, best=-1, threshold=128;
  for(let gray=0;gray<255;gray++){
    count+=counts[gray];
    sum+=gray*counts[gray];
    if(!count||count===pixels)continue;
    const dark=sum/count, light=(total-sum)/(pixels-count);
    const separation=count*(pixels-count)*(dark-light)**2;
    if(separation>best){
      best=separation;
      threshold=(dark+light)/2;
    }
  }
  return threshold;
}

export function detectPhotoOutlines(image, detections) {
  if(!Array.isArray(detections))throw Error('OpenAI returned an invalid lettering analysis.');
  const outlines={};
  for(const detection of detections.slice(0,160)){
    const character=typeof detection?.character==='string'?detection.character.normalize('NFC'):'';
    if(Array.from(character).length!==1||/[\p{C}\p{M}\s]/u.test(character)||outlines[character]?.source==='captured')continue;
    try{
      const {corners,light}=detection;
      if(!Array.isArray(corners)||corners.length!==4||
        !corners.every(point=>Array.isArray(point)&&point.length===2&&
          point.every(value=>Number.isFinite(value)&&value>=0&&value<=1000)))throw Error('Invalid crop.');
      const points=corners.map(([x,y])=>[x*(image.width-1)/1000,y*(image.height-1)/1000]);
      const crop=rectifyPhoto(image,points,300);
      const threshold=letteringThreshold(crop);
      try{
        outlines[character]=traceGlyph(crop,character,{threshold,light:light===true});
      }catch{
        // Reflections can invert a crop's contrast relative to the visual estimate.
        outlines[character]=traceGlyph(crop,character,{threshold,light:light!==true});
      }
    }catch{
      if(Object.hasOwn(outlines,character))continue;
      try{outlines[character]=generatedGlyph(detection,character);}catch{}
    }
  }
  return outlines;
}
