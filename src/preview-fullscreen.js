// The native fullscreen element is the preview container so its canvas can
// still be rotated as a fallback when the orientation lock is denied.
export function createFullscreenController({canvas, container, document:doc, orientation, mobile, onChange=()=>{}}) {
  let expanded = false, pending = false, locked = false, shown = false;
  const outside = [...doc.querySelectorAll('header,.editor')];
  const native = () => doc.fullscreenElement === container;

  function unlock() {
    if (!locked) return;
    locked = false;
    try { orientation?.unlock?.(); } catch {}
  }

  function sync() {
    doc.body.classList.toggle('preview-expanded', expanded);
    doc.body.classList.toggle('preview-landscape', mobile && (expanded || native()));
    for (const element of outside) element.inert = expanded;
    if (!native()) unlock();
    const active = expanded || native();
    if (active !== shown) {
      shown = active;
      onChange(active);
    }
  }

  function closeExpanded() {
    if (!expanded) return false;
    expanded = false;
    sync();
    canvas.focus({preventScroll:true});
    return true;
  }

  doc.addEventListener('fullscreenchange', sync);

  async function toggle() {
    if (pending) return;
    if (closeExpanded()) return;
    pending = true;
    try {
      if (native()) {
        await doc.exitFullscreen();
        sync();
        return;
      }
      if (doc.fullscreenEnabled && container.requestFullscreen) {
        try {
          await container.requestFullscreen();
          sync();
          if (native() && mobile && orientation?.lock) {
            try {
              await orientation.lock('landscape');
              locked = true;
              if (!native()) unlock();
            } catch {}
          }
          return;
        } catch {}
      }
      expanded = true;
      sync();
      canvas.focus({preventScroll:true});
    } finally { pending = false; }
  }

  return {toggle, closeExpanded, isActive:()=>expanded || native()};
}

// Pointer coordinates in the logical canvas (before the optional 90° rotation).
export function canvasPointer(canvas, event) {
  const rect = canvas.getBoundingClientRect();
  const rotated = canvas.ownerDocument.body.classList.contains('preview-landscape') &&
    canvas.clientWidth > canvas.clientHeight && rect.width < rect.height;
  const x = rotated ? event.clientY - rect.top : event.clientX - rect.left;
  const y = rotated ? rect.right - event.clientX : event.clientY - rect.top;
  return {x,y};
}

// Wait for a possible second tap so entering or leaving fullscreen never
// briefly toggles playback. Measure travel from pointerdown, including drags
// which return to their starting position.
export function bindPreviewTaps(canvas, {onTap, onDoubleTap, canTap}) {
  const interval = 350;
  let contact, last, timer;
  const distance = (a, b) => Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
  function cancel() {
    clearTimeout(timer);
    contact = last = undefined;
  }
  canvas.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0) { cancel(); return; }
    contact = event;
  });
  canvas.addEventListener('pointermove', event => {
    if (contact?.pointerId === event.pointerId && distance(contact, event) > 8) cancel();
  });
  canvas.addEventListener('pointercancel', cancel);
  canvas.addEventListener('pointerup', event => {
    const down = contact;
    contact = undefined;
    if (down?.pointerId !== event.pointerId || distance(down, event) > 8 ||
        event.timeStamp - down.timeStamp > interval) return;
    if (last && event.pointerType === last.pointerType &&
        event.timeStamp - last.timeStamp <= interval && distance(last, event) <= 24) {
      cancel();
      onDoubleTap();
      return;
    }
    clearTimeout(timer);
    last = event;
    if (!onTap) return;
    const passenger = canTap();
    timer = setTimeout(() => {
      last = undefined;
      if (passenger && canTap()) onTap();
    }, interval);
  });
  return cancel;
}
