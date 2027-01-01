const CACHE = 'picture-words-v3'
const CORE = ['/', '/index.html', '/manifest.webmanifest', '/icon.svg']

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(CORE)))
  self.skipWaiting()
})

self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((key) => key.startsWith('picture-words-') && key !== CACHE).map((key) => caches.delete(key)))).then(() => self.clients.claim()))
})

self.addEventListener('fetch', (event) => {
  const request = event.request
  const url = new URL(request.url)
  if (request.method !== 'GET' || url.origin !== self.location.origin || url.pathname.startsWith('/api/') || url.pathname.startsWith('/user-images/')) return
  event.respondWith((async () => {
    if (/^\/(words\/generated|assets)\//.test(url.pathname)) {
      const hit = await caches.match(request)
      if (hit) return hit
    }
    try {
      const response = await fetch(request)
      // Never cache missing images or error pages as valid resources.
      if (response.ok && (request.destination !== 'image' || response.headers.get('Content-Type')?.startsWith('image/'))) {
        await caches.open(CACHE).then(cache => cache.put(request, response.clone())).catch(() => {})
      }
      return response
    } catch {
      const cached = await caches.match(request)
      if (cached) return cached
      // Only navigations may use HTML as an offline fallback.
      if (request.mode === 'navigate') return (await caches.match('/index.html')) || Response.error()
      return Response.error()
    }
  })())
})
