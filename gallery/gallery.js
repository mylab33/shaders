import * as THREE from 'three';
import {loadCatalog, loadSource} from '../src/shader-catalog.js?v=fresh1';
import {makeMaterial} from '../src/shader-material.js';
import {DEFAULT_SETTINGS} from '../src/format.js?v=edges1';
import {temporalSample} from '../src/temporal.js?v=speed1';

const picking = window.parent !== window && new URLSearchParams(location.search).has('pick');
const status = document.getElementById('status');
if (picking) {
  document.body.dataset.pick = '';
  document.querySelector('header a').hidden = true;
}

async function start() {
  const catalog = await loadCatalog();
  const previews = [];
  const observer = new IntersectionObserver(entries => {
    for (const entry of entries) previews.find(p => p.canvas === entry.target).visible = entry.isIntersecting;
  });
  const jobs = catalog.shaders.map(async entry => {
    const card = document.createElement('figure'), caption = document.createElement('figcaption');
    card.id = entry.id;
    const canvas = document.createElement('canvas');
    canvas.width = 384;
    canvas.height = 256;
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
    card.append(canvas, caption);
    document.getElementById('cards').append(card);
    const settings = {...DEFAULT_SETTINGS,...catalog.settings,...entry.settings};
    try {
      const material = makeMaterial(await loadSource(entry),settings,0);
      previews.push({canvas, ctx:canvas.getContext('2d'), material, settings, visible:false});
      observer.observe(canvas);
    } catch (error) { canvas.replaceWith(error.message); }
  });
  document.getElementById(location.hash.slice(1))?.scrollIntoView();
  await Promise.all(jobs);
  const renderer = new THREE.WebGLRenderer({antialias:false,alpha:false});
  renderer.setSize(384,256,false);
  const camera = new THREE.OrthographicCamera(-1,1,1,-1,.1,10);
  camera.position.z = 1;
  const scene = new THREE.Scene(), mesh = new THREE.Mesh(new THREE.PlaneGeometry(2,2));
  scene.add(mesh);
  status.textContent = '';
  let last = -Infinity;
  renderer.setAnimationLoop(now => {
    if (document.hidden || now-last < 1000/24) return;
    last = now;
    for (const {canvas, ctx, material, settings, visible} of previews) {
      if (!visible) continue;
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
