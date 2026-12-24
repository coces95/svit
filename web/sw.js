// Без інтернету показуємо те, що завантажили останнього разу
const C='svit-1',SHELL=['./','index.html','app.js','read.js','phone.js','map.js','geo.js','film.js','logo.png','manifest.webmanifest'];
self.addEventListener('install',e=>e.waitUntil(caches.open(C).then(c=>c.addAll(SHELL)).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(l=>Promise.all(l.filter(k=>k!==C).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{const u=new URL(e.request.url);if(e.request.method!=='GET'||u.origin!==location.origin)return;
 // логотипи не змінюються: беремо збережені, а завантаження не переривається, коли картка зникла з екрана
 if(u.pathname.includes('/logo/'))return e.respondWith(caches.match(e.request).then(r=>r??fetch(u.href).then(r=>{if(r.ok){const k=r.clone();caches.open(C).then(c=>c.put(u.href,k))}return r})).catch(()=>Response.error()));
 e.respondWith(fetch(e.request).then(r=>{if(r.ok){const k=r.clone();caches.open(C).then(c=>c.put(e.request,k))}return r}).catch(()=>caches.match(e.request,{ignoreSearch:true}).then(r=>r??Response.error())))});
