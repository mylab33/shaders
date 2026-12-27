// Work on the original PCM frames so cuts don't resample, downmix or quantize the audio.
function readWav(bytes) {
  const view = new DataView(bytes);
  const u16 = i => view.getUint16(i, true);
  const u32 = i => view.getUint32(i, true);
  const tag = i => String.fromCharCode(...new Uint8Array(bytes, i, 4));
  const invalid = 'Invalid or incomplete WAV file.';
  if (bytes.byteLength < 12 || tag(0) !== 'RIFF' || tag(8) !== 'WAVE') throw Error(invalid);
  let fmt, data, size, fmtSize;
  for (let i = 12; i + 8 <= bytes.byteLength;) {
    const n = u32(i + 4);
    if (i + 8 + n > bytes.byteLength) throw Error(invalid);
    if (tag(i) === 'fmt ') { fmt = i + 8; fmtSize = n; }
    if (tag(i) === 'data') { data = i + 8; size = n; break; }
    i += 8 + n + n % 2;
  }
  if (!fmt || fmtSize < 16 || fmtSize > 40 || !size) throw Error(invalid);
  const rate = u32(fmt + 4), channels = u16(fmt + 2), stride = u16(fmt + 12);
  const bits = u16(fmt + 14);
  let format = u16(fmt);
  if (format === 0xfffe && fmtSize >= 40) format = u32(fmt + 24);
  const pcm = {
    8: i => (view.getUint8(i) - 128) / 128,
    16: i => view.getInt16(i, true) / 32768,
    24: i => (u16(i) + (view.getInt8(i + 2) << 16)) / 8388608,
    32: i => view.getInt32(i, true) / 2147483648
  };
  const float = {32: i => view.getFloat32(i, true), 64: i => view.getFloat64(i, true)};
  const sample = format === 1 ? pcm[bits] : format === 3 ? float[bits] : null;
  if (!sample) throw Error('Choose an uncompressed PCM or floating-point WAV.');
  if (!rate || !channels || stride !== channels * bits / 8 || size % stride) throw Error(invalid);
  const length = size / stride;
  if (length > rate * 300) throw Error('Choose up to five minutes of audio.');
  return {bytes, fmt, fmtSize, format, data, rate, channels, stride, length, sample};
}

export function analyzeWav(bytes) {
  const wav = readWav(bytes);
  const {rate, length, data, stride, channels, sample} = wav;
  const step = Math.max(1, Math.round(rate * 0.005));
  const levels = new Float32Array(Math.ceil(length / step));
  // Retain the loudest channel per window, including stereo signals in opposite phase.
  let peak = -Infinity;
  for (let w = 0; w < levels.length; w++) {
    const start = w * step, stop = Math.min(start + step, length);
    let loudest = 0;
    for (let c = 0; c < channels; c++) {
      let sum = 0;
      for (let i = data + start * stride + c * (stride / channels); i < data + stop * stride; i += stride) {
        const value = sample(i);
        if (!Number.isFinite(value)) throw Error('Invalid WAV sample.');
        sum += value * value;
      }
      loudest = Math.max(loudest, sum / (stop - start));
    }
    levels[w] = 10 * Math.log10(loudest);
    peak = Math.max(peak, levels[w]);
  }
  // Estimate the noise floor from the quietest fifth of windows. Limit the
  // threshold relative to the peak for continuous sounds and digital silence.
  const floor = levels.slice().sort()[Math.floor(levels.length * 0.2)];
  const threshold = Math.round(Math.max(-90, peak - 48, Math.min(peak - 12, floor + 10)));
  return {...wav, levels, step, threshold, peak};
}

export function splitSounds({levels, step, length, rate}, threshold, gapMs) {
  const clips = [];
  const gap = Math.ceil(rate * gapMs / 1000);
  // Keep a little room around attacks and tails without sharing frames between clips.
  const pad = Math.min(Math.round(rate * 0.025), Math.floor(gap / 2));
  let last;
  for (let w = 0; w < levels.length; w++) {
    if (levels[w] < threshold) continue;
    const start = w * step;
    if (!last || start - last.end >= gap) {
      last = {start: Math.max(0, start - pad)};
      clips.push(last);
    }
    last.end = (w + 1) * step;
  }
  for (const clip of clips) clip.end = Math.min(length, clip.end + pad);
  return clips;
}

export function clipWav({bytes, fmt, fmtSize, format, data, stride}, {start, end}) {
  // Rebuild just the format, optional float sample count, and audio data.
  // Source cue points and metadata may refer to frames outside this clip.
  const size = (end - start) * stride;
  const fact = 20 + fmtSize + fmtSize % 2;
  const header = fact + (format === 3 ? 12 : 0) + 8;
  const out = new Uint8Array(header + size + size % 2);
  const view = new DataView(out.buffer);
  const label = (i, text) => out.set(new TextEncoder().encode(text), i);
  label(0, 'RIFF');
  view.setUint32(4, out.length - 8, true);
  label(8, 'WAVE');
  out.set(new Uint8Array(bytes, fmt - 8, fmtSize + 8), 12);
  if (format === 3) {
    label(fact, 'fact');
    view.setUint32(fact + 4, 4, true);
    view.setUint32(fact + 8, end - start, true);
  }
  label(header - 8, 'data');
  view.setUint32(header - 4, size, true);
  out.set(new Uint8Array(bytes, data + start * stride, size), header);
  return out;
}
