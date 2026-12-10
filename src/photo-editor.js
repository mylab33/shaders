import {generatedGlyph, rectifyPhoto, traceGlyph} from './photo-glyphs.js';

export function initPhotoEditor({targets, selected, onChange, ai, useMaterialReference}) {
  const $ = id => document.getElementById(id);
  const dialog = $('photo-dialog'), canvas = $('photo-canvas'), context = canvas.getContext('2d');
  const preview = $('photo-mask-preview'), ink = preview.getContext('2d');
  const rectified = document.createElement('canvas');
  const rectifiedContext = rectified.getContext('2d', {willReadFrequently:true});
  let original, corners, crop, cursor, draft, cropPixels, gesture, mode, loadRevision = 0;
  let outlines = {}, active = false, generating, editCharacter;

  function message(text, error = false, id = 'photo-status') {
    $(id).textContent = text;
    $(id).dataset.error = String(error);
  }

  function render() {
    const source = mode === 'capture' ? rectified : original;
    if (!source) return;
    if (canvas.width !== source.width || canvas.height !== source.height) {
      canvas.width = source.width;
      canvas.height = source.height;
    }
    context.drawImage(source,0,0);
    const unit = canvas.width / Math.max(1,canvas.getBoundingClientRect().width);
    context.strokeStyle = '#aaf3d7';
    context.lineWidth = 2 * unit;
    context.fillStyle = '#aaf3d7';
    if (mode === 'corners') {
      context.beginPath();
      corners.forEach(([x,y], index)=>index ? context.lineTo(x,y) : context.moveTo(x,y));
      context.closePath();
      context.stroke();
      for (const [x,y] of corners) context.fillRect(x-6*unit,y-6*unit,12*unit,12*unit);
    } else if (crop) {
      const [[x,y],[u,v]] = crop;
      context.strokeRect(x,y,u-x,v-y);
    }
  }

  function setMode(next) {
    mode = next;
    for (const id of ['photo-corners','photo-reference','photo-capture']) $(id).hidden = next !== 'capture';
    $('photo-rectify').hidden = next !== 'corners';
    $('photo-help').textContent = next === 'corners'
      ? 'Drag the four handles around the lettering, then straighten the photo.'
      : 'Drag a box around one letter, with a little margin. Enter its character and save it.';
    render();
  }

  $('photo-open').onclick = () => {
    dialog.showModal();
    if (original) render();
  };
  $('photo-close').onclick = () => dialog.close();
  $('photo-file').onchange = async event => {
    const file = event.target.files[0];
    if (!file) return;
    const revision = ++loadRevision;
    event.target.value = '';
    let url;
    try {
      if (!['image/jpeg','image/png','image/webp'].includes(file.type) || file.size > 20*1024*1024) {
        throw Error('Choose a JPEG, PNG or WebP image up to 20 MB.');
      }
      message('Loading photo…');
      url = URL.createObjectURL(file);
      const photo = new Image();
      photo.src = url;
      await photo.decode();
      if (revision !== loadRevision) return;
      const scale = Math.min(1,1600/Math.max(photo.naturalWidth,photo.naturalHeight));
      const image = document.createElement('canvas');
      image.width = Math.max(2,Math.round(photo.naturalWidth*scale));
      image.height = Math.max(2,Math.round(photo.naturalHeight*scale));
      const pixels = image.getContext('2d', {willReadFrequently:true});
      pixels.fillStyle = '#fff';
      pixels.fillRect(0,0,image.width,image.height);
      pixels.drawImage(photo,0,0,image.width,image.height);
      original = image;
      const w = image.width-1, h = image.height-1;
      corners = [[.03*w,.03*h],[.97*w,.03*h],[.97*w,.97*h],[.03*w,.97*h]];
      clearCrop();
      $('photo-workspace').hidden = false;
      setMode('corners');
      message('');
    } catch (error) {
      if (revision === loadRevision) message(error.message,true);
    } finally {
      if (url) URL.revokeObjectURL(url);
    }
  };

  $('photo-rectify').onclick = () => {
    try {
      const source = original.getContext('2d').getImageData(0,0,original.width,original.height);
      const result = rectifyPhoto(source,corners);
      rectified.width = result.width;
      rectified.height = result.height;
      rectifiedContext.putImageData(new ImageData(result.data,result.width,result.height),0,0);
      clearCrop();
      setMode('capture');
      message('');
    } catch (error) {
      message(error.message,true);
    }
  };
  $('photo-corners').onclick = () => {
    clearCrop();
    setMode('corners');
    message('');
  };
  $('photo-reference').onclick = () => {
    useMaterialReference(rectified.toDataURL('image/jpeg',.87));
    dialog.close();
  };

  function point(event) {
    const rect = canvas.getBoundingClientRect();
    return [Math.max(0,Math.min(canvas.width-1,(event.clientX-rect.x)*canvas.width/rect.width)),
      Math.max(0,Math.min(canvas.height-1,(event.clientY-rect.y)*canvas.height/rect.height))];
  }
  canvas.onpointerdown = event => {
    if (!event.isPrimary || event.button !== 0) return;
    const position = point(event);
    if (mode === 'corners') {
      const distances = corners.map(([x,y])=>Math.hypot(x-position[0],y-position[1]));
      const nearest = Math.min(...distances);
      if (nearest > 30 * canvas.width / canvas.getBoundingClientRect().width) return;
      gesture = {id:event.pointerId, corner:distances.indexOf(nearest)};
    } else {
      cursor = position;
      crop = [position,position];
      cropPixels = null;
      refreshDraft();
      gesture = {id:event.pointerId};
    }
    canvas.setPointerCapture(event.pointerId);
    render();
  };
  function move(event) {
    if (gesture?.id !== event.pointerId) return;
    if (mode === 'corners') corners[gesture.corner] = point(event);
    else crop = [cursor,point(event)];
    render();
  }
  canvas.onpointermove = move;
  canvas.onpointerup = event => {
    if (gesture?.id !== event.pointerId) return;
    move(event);
    gesture = null;
    if (mode === 'capture') sampleCrop();
  };
  canvas.onlostpointercapture = () => {
    if (gesture && mode === 'capture') clearCrop();
    gesture = null;
    render();
  };

  function clearCrop() {
    crop = cropPixels = null;
    refreshDraft();
  }
  function sampleCrop() {
    const [[x,y],[u,v]] = crop;
    const w = Math.round(Math.abs(u-x)), h = Math.round(Math.abs(v-y));
    if (w < 5 || h < 5) { clearCrop(); render(); return; }
    const sample = document.createElement('canvas'), scale = Math.min(1,300/Math.max(w,h));
    sample.width = Math.max(5,Math.round(w*scale));
    sample.height = Math.max(5,Math.round(h*scale));
    const pixels = sample.getContext('2d');
    pixels.drawImage(rectified,Math.min(x,u),Math.min(y,v),w,h,0,0,sample.width,sample.height);
    cropPixels = pixels.getImageData(0,0,sample.width,sample.height);
    refreshDraft();
  }
  function captureCharacter() {
    const value = $('photo-character').value.trim().normalize('NFC');
    return Array.from(value).length === 1 && !/[\p{C}\p{M}]/u.test(value) ? value : '';
  }
  function refreshDraft() {
    draft = null;
    ink.clearRect(0,0,preview.width,preview.height);
    $('photo-add').disabled = true;
    if (!cropPixels) return;
    try {
      const character = captureCharacter();
      draft = traceGlyph(cropPixels,character || 'A',{
        threshold:Number($('photo-threshold').value), light:$('photo-light').checked,
        tolerance:Number($('photo-smooth').value)
      });
      const points = draft.contours.flat();
      const low = Math.min(...points.map(p=>p[1])), high = Math.max(...points.map(p=>p[1]));
      const scale = Math.min((preview.height-10)/(high-low),(preview.width-10)/draft.advance);
      ink.fillStyle = '#aaf3d7';
      ink.beginPath();
      for (const contour of draft.contours) {
        contour.forEach(([x,y],i)=>ink[i?'lineTo':'moveTo']((preview.width-draft.advance*scale)/2+x*scale,5+(high-y)*scale));
        ink.closePath();
      }
      ink.fill('evenodd');
      const existing = Object.hasOwn(outlines,character);
      $('photo-add').textContent = existing ? 'Replace glyph' : 'Save glyph';
      $('photo-add').disabled = !character;
      message(character ? '' : 'Enter one character for this outline.');
    } catch (error) {
      message(error.message,true);
    }
  }
  for (const id of ['photo-threshold','photo-smooth','photo-character','photo-light']) $(id).oninput = refreshDraft;
  $('photo-add').onclick = () => {
    const character = captureCharacter();
    if (!draft || !character || generating) return;
    try {
      update({...outlines,[character]:draft},character);
      clearCrop();
      render();
      $('photo-character').value = '';
      message(character+' saved. Select another letter or load another photo.');
    } catch (error) {
      message(error.message,true);
    }
  };

  function update(next, character) {
    onChange(next, character);
    outlines = next;
    active = true;
    syncControls();
  }
  function syncControls() {
    const character = selected();
    const glyph = outlines[character];
    const missing = targets().filter(letter=>!Object.hasOwn(outlines,letter)).length;
    const captured = Object.values(outlines).filter(entry=>entry.source==='captured').length;
    const generated = Object.keys(outlines).length-captured;
    $('photo-tools').hidden = !active;
    $('photo-summary').textContent = captured+' from photos · '+generated+' generated · '+missing+' missing';
    $('photo-complete').disabled = Boolean(generating) || !missing || !captured;
    $('photo-open').disabled = Boolean(generating);
    for (const id of ['font-family','font-upload','extra-accents','extra-punctuation','custom-chars']) {
      $(id).disabled = Boolean(generating);
    }
    $('photo-cancel').hidden = !generating;
    $('photo-adjust').hidden = !active;
    $('photo-adjust-title').textContent = character+' · '+(glyph?.source || 'missing');
    $('photo-apply').disabled = Boolean(generating) || !glyph;
    $('photo-generate-one').disabled = Boolean(generating) || !captured || glyph?.source==='captured';
    $('photo-generate-one').textContent = glyph?.source==='generated' ? 'Regenerate glyph' : 'Generate selected glyph';
    if (character !== editCharacter) {
      editCharacter = character;
      $('photo-width').value = $('photo-height').value = '100';
      $('photo-offset').value = '0';
    }
  }

  $('photo-apply').onclick = () => {
    const character = selected(), glyph = outlines[character];
    if (!glyph || generating) return;
    const width = $('photo-width'), height = $('photo-height'), offset = $('photo-offset');
    if (![width,height,offset].every(input=>input.value!=='' && input.reportValidity())) return;
    try {
      const xScale = Number(width.value)/100, yScale = Number(height.value)/100;
      const dy = Number(offset.value);
      const contours = glyph.contours.map(contour=>contour.map(([x,y])=>[Math.round(x*xScale),Math.round(y*yScale+dy)]));
      editCharacter = undefined;
      update({...outlines,[character]:{...glyph,contours,advance:Math.round(glyph.advance*xScale)}},character);
      message(character+' adjusted.',false,'photo-generation-status');
    } catch (error) {
      message(error.message,true,'photo-generation-status');
    }
  };

  async function generate(letters) {
    if (generating || !letters.length || !ai.ensureKey()) return;
    const samples = Object.entries(outlines).filter(([,glyph])=>glyph.source==='captured').slice(0,30)
      .map(([character,{advance,contours}])=>({character,advance,contours}));
    if (!samples.length) return;
    const notes = $('photo-direction').value.trim();
    generating = new AbortController();
    const {signal} = generating, button = $('photo-complete');
    button.setAttribute('aria-busy','true');
    syncControls();
    const status = 'photo-generation-status';
    let completed = 0, rejected = [];
    try {
      for (let start = 0; start < letters.length; start += 8) {
        const batch = letters.slice(start,start+8);
        message('Generating '+(start+1)+'–'+(start+batch.length)+' of '+letters.length+'…',false,status);
        const request = new AbortController();
        const cancel = () => request.abort();
        signal.addEventListener('abort',cancel,{once:true});
        const timeout = setTimeout(cancel,180000);
        let result;
        try {
          result = await ai.generateOutlines(batch,samples,notes,request.signal);
        } finally {
          signal.removeEventListener('abort',cancel);
          clearTimeout(timeout);
        }
        if (signal.aborted) break;
        if (!Array.isArray(result)) throw Error('OpenAI returned an invalid glyph list.');
        const next = {...outlines};
        let count = 0;
        for (const character of batch) {
          if (next[character]?.source==='captured') continue;
          try {
            next[character] = generatedGlyph(result.find(glyph=>glyph?.character===character),character);
            count++;
          } catch {
            rejected.push(character);
          }
        }
        if (count) { update(next); completed += count; }
      }
      const failed = rejected.length ? ' Retry: '+rejected.join(' ')+'.' : '';
      message((signal.aborted?'Generation canceled. ':'')+completed+' glyphs generated.'+failed,Boolean(rejected.length),status);
    } catch (error) {
      const reason = signal.aborted?'Generation canceled.':error.name==='AbortError'?'The request timed out.':error.message;
      message(reason+' '+completed+' glyphs saved.',!signal.aborted,status);
    } finally {
      generating = null;
      button.removeAttribute('aria-busy');
      syncControls();
    }
  }
  $('photo-complete').onclick = () => generate(targets().filter(character=>!Object.hasOwn(outlines,character)));
  $('photo-generate-one').onclick = () => generate([selected()]);
  $('photo-cancel').onclick = () => generating?.abort();

  return {
    syncControls,
    isGenerating:()=>Boolean(generating),
    restore(value, enabled = Boolean(value)) {
      outlines = value || {};
      active = enabled;
      editCharacter = undefined;
      syncControls();
    },
    resetWorkspace() {
      ++loadRevision;
      original = corners = gesture = null;
      clearCrop();
      $('photo-character').value = '';
      $('photo-workspace').hidden = true;
      message('');
      message('',false,'photo-generation-status');
    }
  };
}
