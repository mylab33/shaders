import JSZip from 'jszip';
import {download} from './package.js?v=import-formats1';
import {analyzeWav, splitSounds, clipWav} from './wav-split.js';

export function setupSounds({preview, run, attach}) {
  const el = id => document.getElementById('split-' + id);
  const threshold = el('threshold'), gap = el('gap'), list = el('list');
  const canvas = el('wave'), context = canvas.getContext('2d');
  let wav, clips, selected, base;

  function name(index) {
    return base + '-' + String(index + 1).padStart(3, '0') + '.wav';
  }

  function draw() {
    const {width, height} = canvas;
    const {levels, length} = wav;
    context.clearRect(0, 0, width, height);
    for (const [i, clip] of clips.entries()) {
      context.fillStyle = i === list.selectedIndex ? '#24605e' : '#1c3048';
      context.fillRect(clip.start / length * width, 0, (clip.end - clip.start) / length * width, height);
    }
    const active = clips[list.selectedIndex];
    const scale = levels.length / width;
    for (let x = 0; x < width; x++) {
      let db = -Infinity;
      for (let i = Math.floor(x * scale); i < (x + 1) * scale && i < levels.length; i++) {
        db = Math.max(db, levels[i]);
      }
      const h = db === -Infinity ? 1 : Math.max(1, 10 ** ((db - wav.peak) / 40) * height * 0.9);
      const frame = x / width * length;
      context.fillStyle = active && frame >= active.start && frame < active.end ? '#9ce7e1' : '#829ebf';
      context.fillRect(x, (height - h) / 2, 1, h);
    }
  }

  function select(index) {
    list.selectedIndex = index;
    el('prev').disabled = index <= 0;
    el('next').disabled = index >= clips.length - 1;
    el('duration').textContent = index < 0 ? '' :
      ((clips[index].end - clips[index].start) / wav.rate).toFixed(3) + ' s';
    selected = index < 0 ? null : new File([clipWav(wav, clips[index])], name(index), {type:'audio/wav'});
    preview('split-player', selected);
    draw();
  }

  function updateLabels() {
    el('db').textContent = threshold.value + ' dB';
    el('ms').textContent = gap.value + ' ms';
  }

  function detect() {
    updateLabels();
    clips = splitSounds(wav, threshold.valueAsNumber, gap.valueAsNumber);
    list.replaceChildren(...clips.map(({start, end}, i) => new Option(
      '#' + (i + 1) + ' · ' + (start / wav.rate).toFixed(2) + '–' + (end / wav.rate).toFixed(2) + ' s', i
    )));
    el('selection').hidden = el('zip').disabled = !clips.length;
    el('status').textContent = clips.length === 0 ? 'No sounds detected. Try lowering the threshold.'
      : clips.length === 1 ? 'One sound detected. No separating pause found.'
      : clips.length + ' sounds detected. Choose a sound below or tap the waveform.';
    select(clips.length ? 0 : -1);
  }

  function reset() {
    threshold.value = wav.threshold;
    gap.value = gap.defaultValue;
    detect();
  }
  threshold.oninput = gap.oninput = updateLabels;
  threshold.onchange = gap.onchange = detect;
  el('reset').onclick = reset;
  list.onchange = () => select(list.selectedIndex);
  el('prev').onclick = () => select(list.selectedIndex - 1);
  el('next').onclick = () => select(list.selectedIndex + 1);
  canvas.onclick = event => {
    const frame = event.offsetX / canvas.clientWidth * wav.length;
    const index = clips.findIndex(({start, end}) => frame >= start && frame < end);
    if (index >= 0) select(index);
  };
  el('save').onclick = () => download(selected, selected.name);
  el('attach').onclick = () => attach(selected);
  el('zip').onclick = () => run(async report => {
    report('Preparing WAV files…');
    const zip = new JSZip();
    clips.forEach((clip, i) => zip.file(name(i), clipWav(wav, clip)));
    download(await zip.generateAsync({type:'blob'}), base + '-sounds.zip');
    report('');
  });

  return async file => {
    wav = clips = selected = null;
    preview('split-player', null);
    list.replaceChildren();
    el('controls').hidden = el('zip').disabled = true;
    const status = el('status');
    status.dataset.error = 'false';
    status.textContent = 'Choose a WAV to detect individual sounds automatically.';
    if (!file || !(/\.wav$/i.test(file.name) || /^(audio\/(x-)?wav(e)?|audio\/vnd.wave)$/i.test(file.type))) return;
    status.textContent = 'Detecting sounds…';
    try {
      if (file.size > 32*1024*1024) throw Error('Choose a clip under 32 MB.');
      base = file.name.replace(/\.wav$/i, '').replace(/[\\/:*?"<>|]/g, '_').slice(0, 100) || 'sound';
      wav = analyzeWav(await file.arrayBuffer());
      reset();
      el('controls').hidden = false;
    } catch (error) {
      status.dataset.error = 'true';
      status.textContent = error.message;
    }
  };
}
