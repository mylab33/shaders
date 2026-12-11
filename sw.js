const CACHE='shaderlab-font-picker-v1';
const SHELL=['./','./index.html','./style.css?v=font-picker1','./src/main.js?v=font-picker1','./src/temporal.js?v=speed1','./src/ai.js?v=speed1','./src/import-shader.js','./src/photo-glyphs.js?v=photo2','./src/photo-editor.js?v=photo2','./src/format.js','./src/format.js?v=edges1','./src/geometry.js?v=edges1','./src/extrusions.js?v=profiles1','./src/package.js?v=speed1','./manifest.webmanifest','./icons/icon.svg','./icons/maskable.svg','./docs/voxen-alphabet-v1.md'];
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(SHELL)).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>(k.startsWith('shaders-')||k.startsWith('shaderlab-'))&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{const r=e.request,u=new URL(r.url);if(r.method!=='GET'||u.origin!==self.location.origin||!r.url.startsWith(self.registration.scope))return;
if(r.mode==='navigate'){e.respondWith(fetch(r).catch(()=>caches.match('./index.html')));return;}
e.respondWith(fetch(r).then(response=>{if(response.ok){const copy=response.clone();e.waitUntil(caches.open(CACHE).then(c=>c.put(r,copy)));}return response;}).catch(()=>caches.match(r)));});
