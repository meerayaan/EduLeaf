const CACHE='eduleaf-public-v45';
const assets=['/assets/confirm.js','/assets/confirm.css','/','/courses.json','/icon.svg','/icon-192.png','/icon-512.png','/manifest.webmanifest','/assets/student/account.js','/assets/student/account.css'];
const allowed=new Set([...assets,'/index.html']);
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(assets.map(path=>new Request(path,{cache:'reload'})))).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('eduleaf-public-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('message',e=>{if(e.data==='ACTIVATE_UPDATE')self.skipWaiting()});
self.addEventListener('fetch',e=>{
 const u=new URL(e.request.url);
 if(e.request.method!=='GET'||u.origin!==self.location.origin||u.search||!allowed.has(u.pathname))return;
 e.respondWith((async()=>{
  const c=await caches.open(CACHE);
  const cached=await c.match(e.request);
  if(cached&&['/icon.svg','/icon-192.png','/icon-512.png'].includes(u.pathname))return cached;
  try{
   const r=await fetch(e.request,{cache:'no-store'});
   if(r.ok&&!r.redirected){try{await c.put(e.request,r.clone())}catch{}}
   return r;
  }catch{return cached||(u.pathname==='/index.html'?await c.match('/'):undefined)||new Response('Offline',{status:503});}
 })());
});
