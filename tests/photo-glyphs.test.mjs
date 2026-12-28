import assert from 'node:assert/strict';
import test from 'node:test';
import {detectPhotoOutlines, generatedGlyph, outlineFont, rectifyPhoto, traceGlyph} from '../src/photo-glyphs.js';
import {buildGeometry, glyphShapes, parseFont} from '../src/geometry.js';
import {DEFAULT_SETTINGS} from '../src/format.js';

function image(width, height, color) {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const gray = color(x,y);
      data.set([gray,gray,gray,255],(y*width+x)*4);
    }
  }
  return {width,height,data};
}

test('rectification maps the quadrilateral corners and rejects a crossed crop', () => {
  const source = image(20,20,(x,y)=>x+y*10);
  const corners = [[4,2],[18,4],[16,17],[2,11]];
  const result = rectifyPhoto(source,corners);
  const pixel = (x,y)=>result.data[(y*result.width+x)*4];
  assert.deepEqual([pixel(0,0),pixel(result.width-1,0),
    pixel(result.width-1,result.height-1),pixel(0,result.height-1)],[24,58,186,112]);
  assert.throws(()=>rectifyPhoto(source,[corners[0],corners[2],corners[1],corners[3]]),/clockwise/);
});

test('photo tracing preserves an enclosed counter and detached marks through OTF and extrusion', () => {
  const ring = image(64,64,(x,y)=>x>=12&&x<52&&y>=8&&y<56&&!(x>=22&&x<42&&y>=19&&y<45)?15:245);
  const stemAndDot = image(40,64,(x,y)=>x>=15&&x<25&&(y>=23&&y<57||y>=8&&y<17)?245:15);
  const capturedO = traceGlyph(ring,'O');
  const capturedI = traceGlyph(stemAndDot,'i',{light:true});
  const source = outlineFont({O:capturedO,i:capturedI});
  const {font} = parseFont(source.font.toArrayBuffer(),source.name);
  assert.equal(glyphShapes(font,'O').shapes[0].holes.length,1);
  assert.equal(glyphShapes(font,'i').shapes.length,2);
  const geometry = buildGeometry(font,'O',{...DEFAULT_SETTINGS,extrusion:'Bevel'});
  assert.ok(geometry.getAttribute('position').array.every(Number.isFinite));
  geometry.dispose();
  assert.throws(()=>traceGlyph(image(40,40,()=>15),'O'),/background/);
});

test('generated contours reject invalid paths before entering the font', () => {
  const contours = [[[50,0],[200,700],[350,0]],[[185,110],[200,240],[215,110]]];
  const glyph = generatedGlyph({advance:400,contours},'A');
  const {font} = outlineFont({A:glyph});
  assert.equal(glyph.source,'generated');
  assert.equal(glyphShapes(font,'A').shapes[0].holes.length,1);
  assert.throws(()=>generatedGlyph({advance:400,contours:[[[0,0],[10,10],[10,10]]]},'A'),/contour/);
});


test('extracts letters from OpenAI quadrilaterals and falls back to supplied outlines', () => {
  const photo = image(120,80,(x,y)=>x>=15&&x<=52&&y>=13&&y<=66&&!(x>=25&&x<=43&&y>=24&&y<=55)?40:170);
  const outlines = detectPhotoOutlines(photo,[
    {character:'O',corners:[[65,85],[500,92],[510,920],[60,907]],light:true},
    {character:'O',advance:400,contours:[[[45,0],[325,0],[325,700],[45,700]]]},
    {character:'x',advance:500,contours:[[[50,0],[300,480],[450,480],[200,0]]]},
    {character:'AB',corners:[]},
    {character:'Y',corners:[[0,0],[1001,0],[1001,1000],[0,1000]],light:false}
  ]);
  assert.deepEqual(Object.keys(outlines),['O','x']);
  assert.equal(outlines.O.source,'captured');
  assert.equal(outlines.x.source,'generated');
  assert.equal(glyphShapes(outlineFont(outlines).font,'O').shapes[0].holes.length,1);
  assert.throws(()=>detectPhotoOutlines(photo,null),/invalid lettering analysis/);
});

test('photo font exports a space and preserves the preview text through OTF parsing',()=>{
  const glyph=generatedGlyph({advance:500,contours:[[[40,0],[250,680],[460,0]]]},'A');
  const {font,name}=outlineFont({A:glyph});
  const imported=parseFont(font.toArrayBuffer(),name).font;
  assert.equal(imported.charToGlyph(' ').advanceWidth,330);
  assert.equal(imported.getAdvanceWidth('A A',1000),1330);
});
