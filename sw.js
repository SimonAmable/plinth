// Offline: hashed assets are cached for good, everything else is fetched fresh and kept as a fallback.
const C = 'plinth-8'
// The denoiser is stored up front: Studio cannot finish a picture without it, and it may not have been used before going offline.
const FIRST = ['weights/rt_hdr_alb_nrm_small.tza', 'weights/rt_hdr_alb_nrm.tza']
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(C).then(q => q.addAll(FIRST)).catch(() => 0)) })
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n.startsWith('plinth-') && n !== C).map(n => caches.delete(n)))).then(() => self.clients.claim())))
self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url); if (r.method !== 'GET' || u.origin !== location.origin || r.headers.has('range')) return
  if (u.pathname.startsWith('/__')) return // the line to the local agent: Chrome ends anything a worker handles after five minutes
  const keep = res => { if (res.ok && res.status === 200) { const c = res.clone(); e.waitUntil(caches.open(C).then(q => q.put(r, c))) } return res }
  if (/\/(assets|weights|thumbs|env)\//.test(u.pathname)) e.respondWith(caches.match(r).then(h => h ?? fetch(r).then(keep)))
  else e.respondWith(fetch(r).then(keep).catch(() => caches.match(r, { ignoreSearch: true }).then(h => h ?? caches.match('./')).then(h => h ?? Response.error())))
})
