import {setupSounds} from './sound-editor.js';
import createModule from './rnnoise/rnnoise.js';
import {download} from './package.js?v=import-formats1';

function wav(length) {
  const b = new ArrayBuffer(44 + 2*length);
  const v = new DataView(b);
  const label = (i,s) => [...s].forEach((c,j) => v.setUint8(i+j,c.charCodeAt(0)));
  label(0,'RIFF'); label(8,'WAVEfmt '); label(36,'data');
  for(const [i,n] of [[4,b.byteLength-8],[16,16],[24,48000],[28,96000],[40,2*length]]) v.setUint32(i,n,true);
  for(const [i,n] of [[20,1],[22,1],[32,2],[34,16]]) v.setUint16(i,n,true);
  return v;
}

async function clean(file,report) {
  if(file.size > 32*1024*1024) throw Error('Choose a clip under 32 MB.');
  const audio = await new OfflineAudioContext(1,1,48000).decodeAudioData(await file.arrayBuffer());
  if(audio.duration>300) throw Error('Choose up to five minutes of audio.');
  const channels = Array.from({length:audio.numberOfChannels},(_,c)=>audio.getChannelData(c));
  const m = await createModule({locateFile:name=>new URL('./rnnoise/'+name,import.meta.url).href});
  const state=m._rnnoise_create(0), ptr=m._malloc(480*4);
  const frame=m.HEAPF32.subarray(ptr/4,ptr/4+480);
  const out=wav(audio.length);
  try {
    // RNNoise operates at 48 kHz on 10 ms frames with one frame of delay.
    for(let i=0;i<audio.length+480;i+=480) {
      frame.fill(0);
      for(const channel of channels) {
        for(let j=0;j<480 && i+j<audio.length;j++) frame[j]+=channel[i+j]*32768/channels.length;
      }
      m._rnnoise_process_frame(state,ptr,ptr);
      if(i) for(let j=0;j<480 && i+j-480<audio.length;j++) {
        out.setInt16(44+2*(i+j-480),Math.max(-32768,Math.min(32767,Math.round(frame[j]))),true);
      }
      if(i%96000===0) {
        report('Reducing noise… '+Math.floor(i/audio.length*100)+'%');
        await new Promise(resolve=>setTimeout(resolve,0));
      }
    }
  } finally { m._free(ptr); m._rnnoise_destroy(state); }
  return new File([out.buffer],file.name.replace(/\.[^.]*$/,'').slice(0,100)+'-clean.wav',{type:'audio/wav'});
}

export function setupAudio({attach}) {
  const el=id=>document.getElementById(id);
  const status=el('voice-status');
  const report=message=>{status.textContent=message;};
  async function run(action) {
    const panel=el('audio-editor');
    panel.inert=true;
    status.dataset.error='false';
    try { await action(report); }
    catch (error) { status.dataset.error='true'; report(error.message); }
    finally { panel.inert=false; }
  }
  const players=el('audio-editor').querySelectorAll('audio');
  for(const player of players) {
    player.onplay=()=>{ for(const other of players) if(other!==player) other.pause(); };
  }
  let result;
  const preview=(id,file)=>{
    const player=el(id);
    if(player.src) URL.revokeObjectURL(player.src);
    if(file) player.src=URL.createObjectURL(file);
    else {
      player.removeAttribute('src');
      player.load();
    }
  };
  const useInScene=file=>run(async()=>{
    const title=await attach(file);
    if(title!==null) report('Added to “'+title+'”. Open Scenes to preview your draft.');
  });
  const loadSounds=setupSounds({preview,run,attach:useInScene});
  el('voice-file').onchange=()=>run(async()=>{
    report('');
    result=undefined;
    preview('voice-after',null);
    el('voice-result').hidden=true;
    el('voice-empty').hidden=false;
    const file=el('voice-file').files[0];
    el('voice-process').disabled=!file;
    el('voice-name').textContent=file?.name || 'Up to 5 minutes · 32 MB';
    preview('voice-before',file);
    await loadSounds(file);
  });
  el('voice-process').onclick=()=>run(async()=>{
    report('Reading audio…');
    result=await clean(el('voice-file').files[0],report);
    preview('voice-after',result);
    el('voice-empty').hidden=true;
    el('voice-result').hidden=false;
    report('Ready · 48 kHz mono');
  });
  el('voice-download').onclick=()=>download(result,result.name);
  el('voice-attach').onclick=()=>useInScene(result);
}
