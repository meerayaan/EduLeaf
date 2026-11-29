'use strict';

const CACHE='eduleaf-admin-v4';

const OFFLINE='/admin/offline.html';

self.addEventListener('install',event=>{
  event.waitUntil(
    caches.open(CACHE).then(cache=>
      cache.add(new Request(OFFLINE,{cache:'reload'}))
    ).then(()=>self.skipWaiting())
  );
});

self.addEventListener('activate',event=>{
  event.waitUntil(
    caches.keys().then(keys=>
      Promise.all(
        keys.filter(key=>
          key.startsWith('eduleaf-admin-')&&key!==CACHE
        ).map(key=>caches.delete(key))
      )
    ).then(()=>self.clients.claim())
  );
});

self.addEventListener('message',event=>{
  if(event.data==='ACTIVATE_UPDATE')
    self.skipWaiting();
});

self.addEventListener('fetch',event=>{
  const request=event.request;
  const url=new URL(request.url);

  if(url.origin!==self.location.origin)return;

  if(request.mode==='navigate'&&
     request.method==='GET'&&
     url.pathname.startsWith('/admin/')){

    event.respondWith((async()=>{
      try{
        return await fetch(request,{cache:'no-store'});
      }catch{
        return await caches.match(OFFLINE)||
          new Response('Connection unavailable',{
            status:503,
            headers:{'Content-Type':'text/plain'}
          });
      }
    })());

    return;
  }

  if(url.pathname.startsWith('/api/')){
    event.respondWith(fetch(request,{cache:'no-store'}));
  }
});
