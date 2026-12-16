const CACHE="mythos-archive-v2.60";
const CORE=["./","./index.html","./style.css","./media-library.css","./app.js","./media-library.js","./works.json","./readings.json","./original-texts.json","./entities.json","./timeline.json","./books.json","./maps.json","./manifest.webmanifest","./icon.svg","./icon-192.png","./icon-512.png","./icon-maskable-512.png"];
self.addEventListener("install",event=>{
 event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(CORE)).then(()=>self.skipWaiting()));
});
self.addEventListener("activate",event=>{
 event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>key.startsWith("mythos-archive-")&&key!==CACHE).map(key=>caches.delete(key)))).then(()=>self.clients.claim()));
});
self.addEventListener("fetch",event=>{
 const request=event.request;
 if(request.method!=="GET"||new URL(request.url).origin!==self.location.origin)return;
 event.respondWith((async()=>{
  const cache=await caches.open(CACHE);
  try{
   const fresh=await fetch(request,{cache:"no-store"});
   if(fresh&&fresh.ok)cache.put(request,fresh.clone());
   return fresh;
  }catch(error){
   const cached=await cache.match(request);
   if(cached)return cached;
   return cache.match("./index.html");
  }
 })());
});
