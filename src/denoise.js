import {setupSounds} from './sound-editor.js';
import {prepareAudio} from './audio-processing.js';
import {download} from './package.js?v=import-formats1';

export function setupAudio({attach}) {
  const el=id=>document.getElementById(id);
  const status=el('voice-status');
  const report=message=>{status.textContent=message;};
  const panels=el('audio-editor').querySelectorAll('.audio-track');
  async function run(action) {
    if(panels[0].inert) return;
    for(const panel of panels) panel.inert=true;
    status.dataset.error='false';
    try { await action(report); }
    catch (error) { status.dataset.error='true'; report(error.message); }
    finally { for(const panel of panels) panel.inert=false; }
  }
  const players=el('audio-editor').querySelectorAll('audio');
  for(const player of players) {
    player.onplay=()=>{ for(const other of players) if(other!==player) other.pause(); };
  }
  let result, extracted;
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
  const sounds=setupSounds({preview,run,attach:useInScene});
  const fileInput=el('voice-file'), reduce=el('voice-reduce');
  const process=el('voice-process');
  function clearResults() {
    result=extracted=null;
    sounds.clear();
    preview('voice-after',null);
    el('voice-result').hidden=true;
    el('voice-tracks').hidden=true;
    status.dataset.error='false';
    report('');
  }
  fileInput.onchange=()=>{
    clearResults();
    const file=fileInput.files[0];
    process.disabled=!file;
    el('voice-name').textContent=file?.name || 'Choose a file to start.';
    el('voice-before').hidden=!file;
    preview('voice-before',file);
  };
  reduce.onchange=()=>{
    clearResults();
    el('voice-steps').textContent=reduce.checked
      ? 'Convert to WAV → Reduce noise → Detect individual sounds'
      : 'Detect individual sounds without noise reduction.';
  };
  process.onclick=()=>run(async()=>{
    clearResults();
    el('voice-before').pause();
    const file=fileInput.files[0];
    const duration=el('voice-before').duration;
    if(Number.isFinite(duration) && duration>300) throw Error('Choose a recording up to five minutes long.');
    const base=file.name.replace(/\.[^.]*$/,'').replace(/[\\/:*?"<>|]/g,'_').slice(0,100) || 'sound';
    const {bytes,converted}=await prepareAudio(file,reduce.checked,report);
    report('Detecting individual sounds…');
    await new Promise(resolve=>setTimeout(resolve,0));
    sounds.load(bytes,base);
    if(converted) {
      extracted=new File([converted],base+'-converted.wav',{type:'audio/wav'});
      el('voice-tracks').hidden=false;
    }
    if(reduce.checked) {
      result=new File([bytes],base+'-clean.wav',{type:'audio/wav'});
      preview('voice-after',result);
      el('voice-result').hidden=false;
    }
    report(reduce.checked ? 'Analysis complete · Cleaned WAV · 48 kHz mono' : 'Ready · Noise reduction off.');
  });
  el('voice-converted').onclick=()=>download(extracted,extracted.name);
  el('voice-download').onclick=()=>download(result,result.name);
  el('voice-attach').onclick=()=>useInScene(result);
}
