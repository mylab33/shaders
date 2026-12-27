import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {prepareAudio, toWav} from '../src/audio-processing.js';
import {analyzeWav, splitSounds} from '../src/wav-split.js';

function audio(...channels) {
  return {length:channels[0].length, numberOfChannels:channels.length, getChannelData:i=>channels[i]};
}

test('WAV conversion mixes channels and clamps signed 16-bit samples', () => {
  const wav = analyzeWav(toWav(audio([1,-1,0.5,0],[1,-1,0,-0.5])));
  assert.equal(wav.channels,1);
  assert.equal(wav.rate,48000);
  assert.deepEqual([...new Int16Array(wav.bytes,wav.data)], [32767,-32768,8192,-8192]);
  assert.throws(()=>toWav(audio([])), /No audio/);
  assert.throws(()=>toWav({length:300*48000+1,numberOfChannels:1}), /five minutes/);
});

test('MP4 processing preserves the converted WAV and passes cleaned samples to detection', async t => {
  // Emulate only the browser decoder. Run the actual local RNNoise module.
  const source = new Float32Array(96073);
  for (let i=0; i<source.length; i++) {
    if ((i>12000 && i<30000) || (i>58000 && i<79000)) source[i]=0.3*Math.sin(i/17);
  }
  globalThis.OfflineAudioContext = class {
    constructor(channels,length,rate) { assert.equal(rate,48000); }
    async decodeAudioData() { return audio(source); }
  };
  t.after(()=>delete globalThis.OfflineAudioContext);
  t.mock.method(globalThis,'fetch',async url=>new Response(await readFile(new URL(url)),{
    headers:{'Content-Type':'application/wasm'}
  }));
  const messages = [];
  const {bytes,converted} = await prepareAudio(new File(['video'],'sample.mp4'),true,m=>messages.push(m));
  const original = await converted.arrayBuffer();
  assert.deepEqual(original,toWav(audio(source)));
  assert.notDeepEqual(bytes,original);
  assert.match(messages[0],/Converting/);
  assert.match(messages.at(-1),/Reducing noise/);
  const wav = analyzeWav(bytes);
  assert.equal(wav.length,source.length);
  assert.equal(splitSounds(wav,wav.threshold,160).length,2);
});

test('direct WAV splitting keeps the source and rejects oversized files before decoding', async () => {
  const source = new File(['unchanged'],'source.WAV');
  const {bytes,converted} = await prepareAudio(source,false);
  assert.deepEqual(bytes,await source.arrayBuffer());
  assert.equal(converted,null);
  await assert.rejects(prepareAudio({name:'large.mp4',size:257*1024*1024},true),/256 MB/);
  await assert.rejects(prepareAudio({name:'large.wav',size:33*1024*1024},true),/32 MB/);
});
