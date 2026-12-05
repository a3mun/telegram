const CACHE="v2ray-publisher-v11";
const ASSETS=["./","./index.html","./style.css","./app.js","./manifest.webmanifest","./icon.svg"];

self.addEventListener("install",event=>{
  event.waitUntil((async()=>{
    const cache=await caches.open(CACHE);
    await Promise.all(ASSETS.map(async asset=>{
      const response=await fetch(new Request(asset,{cache:"reload"}));
      if(response.ok) await cache.put(asset,response);
    }));
    await self.skipWaiting();
  })());
});

self.addEventListener("activate",event=>{
  event.waitUntil((async()=>{
    const keys=await caches.keys();
    await Promise.all(keys.filter(key=>key!==CACHE).map(key=>caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener("fetch",event=>{
  const request=event.request;
  const url=new URL(request.url);
  if(request.method!=="GET"||url.origin!==self.location.origin) return;
  if(url.pathname.includes("/api/")||url.pathname.endsWith("/health")) return;

  event.respondWith((async()=>{
    try{
      const response=await fetch(request);
      if(response.ok){
        const cache=await caches.open(CACHE);
        await cache.put(request,response.clone());
      }
      return response;
    }catch{
      const cached=await caches.match(request);
      if(cached) return cached;
      if(request.mode==="navigate") return (await caches.match("./index.html"))||Response.error();
      return Response.error();
    }
  })());
});
