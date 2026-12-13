// Scene playback always wraps while preserving elapsed time past the boundary.
export function advanceSceneLoop(time, delta, duration) {
  const total = time + Math.max(0, delta);
  return {time:total % duration, wrapped:total >= duration};
}

// Timeline motion is independent of the procedural animation in the object's local frame.
export function sampleMotion(object, time) {
  const frames = object.keyframes ?? [];
  const baseScale = object.scale ?? [1,1,1];
  let a = {time:0, position:object.position, rotation:object.rotation, scale:baseScale};
  for (const b of frames) {
    if (time >= b.time) { a = b; continue; }
    let t = Math.max(0, (time - a.time) / (b.time - a.time));
    if (b.easing === 'ease') t = t * t * (3 - 2 * t);
    if (b.easing === 'hold') t = 0;
    const mix = field => (a[field] ?? baseScale).map((v, i) => v + ((b[field] ?? baseScale)[i] - v) * t);
    return {position:mix('position'), rotation:mix('rotation'), scale:mix('scale')};
  }
  return {position:a.position, rotation:a.rotation, scale:a.scale ?? baseScale};
}

export function sampleAnimation(animation, seconds) {
  const position = [0,0,0], rotation = [0,0,0], scale = [1,1,1];
  if (!animation || animation.speed === 0) return {position, rotation, scale};
  const {type, amplitude:a, speed, direction} = animation;
  const t = Math.max(0, seconds) * speed * Math.PI * 2;
  if (type === 'bounce') {
    position[1] = Math.abs(Math.sin(t)) * a;
  } else if (type === 'dance') {
    position[0] = Math.sin(t) * a * .25;
    rotation[1] = Math.sin(t) * a;
    rotation[2] = Math.sin(t * 2) * a * .35;
  } else if (type === 'flow') {
    const axis = ['x','y','z'].indexOf(direction);
    position[axis] = Math.sin(t) * a;
    const stretch = 1 + Math.sin(t) * Math.min(a, .8) * .3;
    scale[axis] = stretch;
    scale[(axis + 1) % 3] = 1 / Math.sqrt(stretch);
    scale[(axis + 2) % 3] = 1 / Math.sqrt(stretch);
  }
  return {position, rotation, scale};
}
