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
    const active = expanded || native();
    if (active !== shown) {
      shown = active;
      onChange(active);
    }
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
