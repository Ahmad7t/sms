// sw.js — VMPS ERP Service Worker (Improvement #2)
const CACHE_NAME = 'vmps-erp-v1';
const STATIC_ASSETS = ['/', '/index.html'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE_NAME).then(c => c.addAll(STATIC_ASSETS)).catch(()=>{}));
  self.skipWaiting();
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k=>k!==CACHE_NAME).map(k=>caches.delete(k)))));
  self.clients.claim();
});

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  // GAS API: network-first, offline fallback from cache
  if (url.hostname.includes('script.google.com') || url.hostname.includes('googleapis.com')) {
    e.respondWith(
      fetch(e.request.clone()).then(r => {
        if (r.ok) caches.open(CACHE_NAME).then(c => c.put(e.request, r.clone()));
        return r;
      }).catch(() => caches.match(e.request).then(c => c || new Response(
        JSON.stringify({ success:false, error:'OFFLINE', message:'Offline — showing cached data.', _offline:true }),
        { headers: { 'Content-Type':'application/json' } }
      )))
    );
    return;
  }
  if (e.request.method === 'GET') {
    e.respondWith(caches.match(e.request).then(cached => {
      const net = fetch(e.request).then(r => { if (r.ok) caches.open(CACHE_NAME).then(c=>c.put(e.request,r.clone())); return r; }).catch(()=>cached);
      return cached || net;
    }));
  }
});
