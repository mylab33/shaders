import test from 'node:test';
import assert from 'node:assert/strict';
import {analyzeWav, splitSounds, clipWav} from '../src/wav-split.js';

function recording(length, {channels=1, bits=16, format=1, rate=8000}={}) {
  const stride = channels * bits / 8;
  // Include an odd-sized metadata chunk with a pad byte.
  const bytes = Buffer.alloc(54 + length * stride);
  bytes.write('RIFF');
  bytes.writeUInt32LE(bytes.length - 8, 4);
  bytes.write('WAVEfmt ', 8);
  bytes.writeUInt32LE(16, 16);
  bytes.writeUInt16LE(format, 20);
  bytes.writeUInt16LE(channels, 22);
  bytes.writeUInt32LE(rate, 24);
  bytes.writeUInt32LE(rate * stride, 28);
  bytes.writeUInt16LE(stride, 32);
  bytes.writeUInt16LE(bits, 34);
  bytes.write('JUNK', 36);
  bytes.writeUInt32LE(1, 40);
  bytes.write('data', 46);
  bytes.writeUInt32LE(length * stride, 50);
  return {bytes:bytes.buffer, samples:bytes.subarray(54)};
}

test('split at quiet gaps, retain short internal pauses and trim edges', () => {
  const {bytes,samples} = recording(8000);
  const frames = new Int16Array(samples.buffer, samples.byteOffset);
  frames.fill(20);
  frames.fill(-8000,800,1600);
  frames.fill(4000,2000,2400);
  frames.fill(-1200,4800,6000);
  const wav = analyzeWav(bytes);
  assert.deepEqual(splitSounds(wav,wav.threshold,160), [
    {start:600,end:2600}, {start:4600,end:6200}
  ]);
  assert.equal(splitSounds(wav,wav.threshold,50).length,3);
  assert.equal(splitSounds(wav,wav.threshold,310).length,1);
  assert.equal(splitSounds(wav,-20,160).length,1);
});

test('preserve stereo 24-bit samples including opposite phases and partial final window', () => {
  const {bytes,samples} = recording(5001,{channels:2,bits:24,rate:44100});
  for (let i=0; i<2000; i++) {
    samples.writeIntLE(4000000,i*6,3);
    samples.writeIntLE(-4000000,i*6+3,3);
  }
  samples.writeIntLE(-8000000,samples.length-3,3);
  const wav = analyzeWav(bytes);
  const clips = splitSounds(wav,wav.threshold,30);
  assert.equal(clips.length,2);
  assert.equal(clips[0].start,0);
  assert.equal(clips[1].end,5001);
  assert.ok(clips[0].end <= clips[1].start);
  for (const clip of clips) {
    const out = clipWav(wav,clip);
    const parsed = analyzeWav(out.buffer);
    assert.equal(parsed.rate,44100);
    assert.equal(parsed.channels,2);
    assert.equal(parsed.stride,6);
    assert.deepEqual(Buffer.from(out.subarray(parsed.data)),samples.subarray(clip.start*6,clip.end*6));
  }
});

test('digital silence, isolated transient and unsigned 8-bit padding', () => {
  const {bytes,samples} = recording(801,{bits:8});
  samples.fill(128);
  const silent = analyzeWav(bytes);
  assert.deepEqual(splitSounds(silent,silent.threshold,160),[]);
  samples[800] = 255;
  const wav = analyzeWav(bytes);
  const [clip] = splitSounds(wav,wav.threshold,160);
  assert.deepEqual(clip,{start:600,end:801});
  const out = clipWav(wav,clip);
  assert.equal(out.length,246);
  assert.equal(analyzeWav(out.buffer).length,201);
});

test('continuous floating point sound is one clip with an updated fact chunk', () => {
  const {bytes,samples} = recording(8000,{format:3,bits:32});
  for (let i=0; i<samples.length; i+=4) samples.writeFloatLE(-0.25,i);
  const wav = analyzeWav(bytes);
  assert.deepEqual(splitSounds(wav,wav.threshold,160),[{start:0,end:8000}]);
  const out = clipWav(wav,{start:100,end:500});
  assert.equal(Buffer.from(out).readUInt32LE(44),400);
  assert.equal(analyzeWav(out.buffer).length,400);
});

test('reject invalid, truncated, compressed or overlong recordings', () => {
  assert.throws(()=>analyzeWav(new ArrayBuffer(4)),/Invalid/);
  assert.throws(()=>analyzeWav(recording(100).bytes.slice(0,-2)),/Invalid/);
  assert.throws(()=>analyzeWav(recording(100,{format:7}).bytes),/uncompressed/);
  assert.throws(()=>analyzeWav(recording(8000*300+1).bytes),/five minutes/);
});
