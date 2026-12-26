// Never cache HTML, authentication responses, project data or user uploads.
const CACHE='shaderlab-studio-1';
const publicAssets=/^\/(?:icons\/[\w-]+\.(?:png|svg)|src\/(?:assets\/smoke\.png|rnnoise\/rnnoise\.wasm))$/;

self.addEventListener('activate',event=>{
  event.waitUntil((async()=>{
    for (const key of await caches.keys()) {
      if (key.startsWith('shaderlab-studio-') && key!==CACHE) await caches.delete(key);
    }
    await self.clients.claim();
  })());
});

self.addEventListener('fetch',event=>{
  const request=event.request;
  const url=new URL(request.url);
  if (request.method!=='GET' || url.origin!==self.location.origin) return;
  if (request.mode==='navigate' && (url.pathname==='/' || url.pathname==='/index.html')) {
    event.respondWith(fetch(request).catch(()=>new Response(
      '<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><title>ShaderLab</title>'+
      '<body style="font:18px system-ui;background:#0c101b;color:#e8eaf4;padding:8vw"><h1>ShaderLab</h1>'+
      '<p>Connect to the internet to open your studio.</p><button onclick="location.reload()">Try again</button>',
      {status:503,headers:{'Content-Type':'text/html; charset=utf-8'}})));
    return;
  }
  if (!publicAssets.test(url.pathname)) return;
  event.respondWith((async()=>{
    const cache=await caches.open(CACHE);
    const cached=await cache.match(request);
    if (cached) return cached;
    const response=await fetch(request);
    if (response.ok && !response.redirected && !response.headers.get('Content-Type')?.includes('html')) {
      await cache.put(request,response.clone()).catch(()=>{});
    }
    return response;
  })());
});
