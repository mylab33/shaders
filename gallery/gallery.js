import * as THREE from 'three';
import {loadCatalog, loadSource} from '../src/shader-catalog.js?v=fresh1';
import {makeMaterial} from '../src/shader-material.js';
import {DEFAULT_SETTINGS} from '../src/format.js?v=edges1';
import {temporalSample} from '../src/temporal.js?v=speed1';
import {bindPreviewTaps} from '../src/preview-fullscreen.js?v=gallery1';

const previewWidth = 384, previewHeight = 256;
const picking = window.parent !== window && new URLSearchParams(location.search).has('pick');
const status = document.getElementById('status');
if (picking) {
  document.body.dataset.pick = '';
  document.querySelector('header a').hidden = true;
}

let expandedCanvas = null, fullscreenPending = false;

function closeExpanded() {
  if (!expandedCanvas) return;
  expandedCanvas.classList.remove('gallery-fullscreen');
  expandedCanvas.focus({preventScroll:true});
  expandedCanvas = null;
}

async function toggleFullscreen(canvas) {
  if (fullscreenPending) return;
  if (expandedCanvas) {
    closeExpanded();
    return;
  }
  fullscreenPending = true;
  try {
    if (document.fullscreenElement === canvas) {
      await document.exitFullscreen();
      return;
    }
    if (document.fullscreenEnabled && canvas.requestFullscreen) {
      await canvas.requestFullscreen();
      return;
    }
  } catch {
    if (document.fullscreenElement === canvas) return;
  } finally {
    fullscreenPending = false;
  }
  expandedCanvas = canvas;
  canvas.classList.add('gallery-fullscreen');
  canvas.focus({preventScroll:true});
}

if (!picking) document.addEventListener('keydown', event => {
  if (event.key === 'Escape') closeExpanded();
});

async function start() {
  const catalog = await loadCatalog();
  const previews = [];
  const observer = new IntersectionObserver(entries => {
    for (const entry of entries) previews.find(p => p.canvas === entry.target).visible = entry.isIntersecting;
  });
  // New shaders are appended to catalog.json. Show the latest additions first.
  const jobs = catalog.shaders.slice().reverse().map(async entry => {
    const card = document.createElement('figure'), caption = document.createElement('figcaption');
    card.id = entry.id;
    const preview = document.createElement('div');
    preview.className = 'shader-preview';
    const canvas = document.createElement('canvas');
    canvas.width = previewWidth;
    canvas.height = previewHeight;
    canvas.setAttribute('aria-label', entry.name);
    const title = document.createElement(picking ? 'span' : 'a');
    title.textContent = entry.name;
    if (!picking) title.href = '#' + entry.id;
    caption.append(title);
    if (picking) {
      const select = document.createElement('button');
      select.textContent = 'Add';
      select.setAttribute('aria-label', 'Add ' + entry.name);
      caption.append(select);
      card.onclick = () => parent.postMessage({type:'shaderlab:pick', id:entry.id},location.origin);
    } else {
      const download = document.createElement('a');
      download.href = entry.file;
      download.download = entry.file;
      download.textContent = 'GLSL';
      caption.append(download);
    }
    preview.append(canvas);
    card.append(preview, caption);
    document.getElementById('cards').append(card);
    const settings = {...DEFAULT_SETTINGS,...catalog.settings,...entry.settings};
    try {
      const material = makeMaterial(await loadSource(entry),settings,0);
      previews.push({canvas, ctx:canvas.getContext('2d'), material, settings, visible:false});
      observer.observe(canvas);
      if (!picking) {
        canvas.tabIndex = 0;
        canvas.setAttribute('aria-keyshortcuts', 'Enter');
        canvas.classList.add('fullscreen-preview');
        bindPreviewTaps(canvas, {onDoubleTap:() => toggleFullscreen(canvas)});
        canvas.addEventListener('keydown', event => {
          if (event.key === 'Enter' && !event.repeat) {
            event.preventDefault();
            toggleFullscreen(canvas);
          }
        });
      }
    } catch (error) { preview.replaceWith(error.message); }
  });
  document.getElementById(location.hash.slice(1))?.scrollIntoView();
  await Promise.all(jobs);
  const renderer = new THREE.WebGLRenderer({antialias:false,alpha:false});
  const camera = new THREE.OrthographicCamera(-1,1,1,-1,.1,10);
  camera.position.z = 1;
  const scene = new THREE.Scene(), mesh = new THREE.Mesh(new THREE.PlaneGeometry(2,2));
  scene.add(mesh);
  status.textContent = '';
  let last = -Infinity;
  renderer.setAnimationLoop(now => {
    if (document.hidden || now-last < 1000/24) return;
    last = now;
    const fullscreenCanvas = document.fullscreenElement || expandedCanvas;
    for (const {canvas, ctx, material, settings, visible} of previews) {
      if (fullscreenCanvas ? canvas !== fullscreenCanvas : !visible) continue;
      let width = previewWidth;
      if (fullscreenCanvas) {
        const fittedWidth = Math.min(canvas.clientWidth, canvas.clientHeight * previewWidth / previewHeight);
        width = Math.max(previewWidth, Math.min(1920, Math.round(fittedWidth * window.devicePixelRatio)));
      }
      const height = Math.round(width * previewHeight / previewWidth);
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }
      if (renderer.domElement.width !== width || renderer.domElement.height !== height) {
        renderer.setSize(width,height,false);
      }
      const sample = temporalSample(now*.001*settings.speed,settings);
      material.uniforms.u_time.value = material.uniforms.iTime.value = sample.time;
      material.uniforms.u_phase.value = sample.phase;
      mesh.material = material;
      renderer.render(scene,camera);
      ctx.drawImage(renderer.domElement,0,0,canvas.width,canvas.height);
    }
  });
}
start().catch(error => { status.textContent = 'Preview unavailable. ' + error.message; });
