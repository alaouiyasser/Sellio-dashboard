// Sellio Confirm service worker (scope /confirm): makes the confirmation app installable on its own (its own
// icon, its own push subscription, separate from the dashboard's /sw.js) and shows the offline page when there
// is no connection. It never caches API calls or pages: orders must always come fresh from the server.
// v2: redesigned offline page.
// v3: offline page hides its button once the connection is back.
const CACHE = 'sellio-confirm-v3'
const OFFLINE_URL = '/offline.html'
const SHELL = [OFFLINE_URL, '/icons/icon-192.png', '/icons/icon-512.png']

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE).then((c) => c.addAll(SHELL.map((u) => new Request(u, { cache: 'reload' })))).catch(() => { /* cached next time */ })
      .then(() => self.skipWaiting())
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('sellio-confirm-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  )
})

self.addEventListener('fetch', (event) => {
  const req = event.request
  if (req.mode !== 'navigate') return
  event.respondWith(fetch(req).catch(() => caches.match(OFFLINE_URL)))
})

/** Only a page of the confirmation app: never another path, never a full URL. */
function safeLink(link) {
  return typeof link === 'string' && /^\/confirm(?:[/?#][\w\-./?=&%#]*)?$/.test(link) ? link : '/confirm'
}

// Every push ends with showNotification, even on error: iOS revokes subscriptions after silent pushes.
self.addEventListener('push', (event) => {
  event.waitUntil((async () => {
    let p = null
    try { p = event.data ? event.data.json() : null } catch (e) { /* generic notification below */ }
    const options = {
      body: p && typeof p.body === 'string' ? p.body : '',
      icon: '/icons/icon-192.png',
      badge: '/icons/icon-192.png',
      data: { link: safeLink(p && p.link) },
      renotify: true,
    }
    if (p && typeof p.tag === 'string' && p.tag) options.tag = p.tag
    await self.registration.showNotification(p && typeof p.title === 'string' && p.title ? p.title : 'Sellio Confirm', options)
  })())
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const url = safeLink(event.notification.data && event.notification.data.link)
  event.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
    for (const w of wins) {
      if (new URL(w.url).pathname.startsWith('/confirm') && 'focus' in w) {
        if ('navigate' in w) await w.navigate(url).catch(() => {})
        return w.focus()
      }
    }
    return self.clients.openWindow(url)
  })())
})
