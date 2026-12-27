import createModule from './rnnoise/rnnoise.js';

const rate = 48000;
const header = 44;
const frameSize = 480;

function pcm16(value) {
  return Math.max(-32768, Math.min(32767, Math.round(value)));
}

// Use the same 48 kHz mono PCM format for the extracted WAV and RNNoise.
export function toWav(audio) {
  if (!audio.length || !audio.numberOfChannels) throw Error('No audio track found.');
  if (audio.length > rate * 300) throw Error('Choose up to five minutes of audio.');
  const bytes = new ArrayBuffer(header + 2 * audio.length);
  const view = new DataView(bytes);
  const label = (i,s) => [...s].forEach((c,j) => view.setUint8(i+j,c.charCodeAt(0)));
  label(0,'RIFF'); label(8,'WAVEfmt '); label(36,'data');
  for (const [i,n] of [[4,bytes.byteLength-8],[16,16],[24,rate],[28,rate*2],[40,2*audio.length]]) view.setUint32(i,n,true);
  for (const [i,n] of [[20,1],[22,1],[32,2],[34,16]]) view.setUint16(i,n,true);
  const channels = Array.from({length:audio.numberOfChannels}, (_,c) => audio.getChannelData(c));
  for (let i=0; i<audio.length; i++) {
    let sum = 0;
    for (const channel of channels) sum += channel[i];
    view.setInt16(header + i*2, pcm16(sum * 32768 / channels.length), true);
  }
  return bytes;
}

async function convert(file) {
  const context = new OfflineAudioContext(1, 1, rate);
  const bytes = await file.arrayBuffer();
  let decoded;
  try {
    decoded = await context.decodeAudioData(bytes);
  } catch {
    throw Error('Cannot read the audio track. Choose an MP4 with sound in a codec your browser supports, or an audio file.');
  }
  return toWav(decoded);
}

async function clean(bytes, report) {
  const m = await createModule({locateFile:name => new URL('./rnnoise/'+name,import.meta.url).href});
  const state = m._rnnoise_create(0), ptr = m._malloc(frameSize*4);
  const frame = m.HEAPF32.subarray(ptr/4, ptr/4+frameSize);
  const out = new DataView(bytes);
  const length = (bytes.byteLength - header) / 2;
  try {
    // RNNoise delays output by one frame. Flush the last partial frame with zeros.
    for (let i=0; i<length+frameSize; i+=frameSize) {
      frame.fill(0);
      for (let j=0; j<frameSize && i+j<length; j++) {
        frame[j] = out.getInt16(header + 2*(i+j), true);
      }
      m._rnnoise_process_frame(state,ptr,ptr);
      if (i) for (let j=0; j<frameSize && i+j-frameSize<length; j++) {
        out.setInt16(header + 2*(i+j-frameSize), pcm16(frame[j]), true);
      }
      if (i%96000 === 0) {
        report('Reducing noise… ' + Math.min(100,Math.floor(i/length*100)) + '%');
        await new Promise(resolve => setTimeout(resolve,0));
      }
    }
  } finally { m._free(ptr); m._rnnoise_destroy(state); }
}

export async function prepareAudio(file, reduceNoise, report) {
  const mp4 = /\.mp4$/i.test(file.name) || file.type === 'video/mp4';
  const limit = mp4 ? 256 : 32;
  if (file.size > limit*1024*1024) throw Error('Choose a file up to ' + limit + ' MB.');
  if (!reduceNoise && /\.wav$/i.test(file.name)) {
    return {bytes:await file.arrayBuffer(), converted:null};
  }
  report('Converting the audio track to WAV…');
  const bytes = await convert(file);
  // Snapshot the converted WAV before the in-place noise reduction pass.
  const converted = new Blob([bytes], {type:'audio/wav'});
  if (reduceNoise) {
    report('Reducing noise…');
    await clean(bytes, report);
  }
  return {bytes, converted};
}
