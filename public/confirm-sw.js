// Sellio Confirm service worker (scope /confirm): makes the confirmation app installable on its own (its own
// icon, its own push subscription, separate from the dashboard's /sw.js) and shows the offline page when there
// is no connection. It never caches API calls or pages: orders must always come fresh from the server.
// v2: redesigned offline page.
// v3: offline page hides its button once the connection is back.
// v4: opens without network (week 2): the /confirm page and its scripts are kept from the last visit (the page is
//     always asked to the network first; the copy is used only when there is none). Orders still never come from
//     here: the app keeps its own copy of the last list and shows « Hors ligne ».
const CACHE = 'sellio-confirm-v4'
const PAGES = 'sellio-confirm-pages-v1'
const ASSETS = 'sellio-confirm-assets-v1'
const ASSETS_MAX = 200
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
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('sellio-confirm-') && ![CACHE, PAGES, ASSETS].includes(k)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  )
})

/** The app's own page (not /confirm/login or /confirm/invite, which need the network anyway). */
const isAppPage = (url) => url.origin === self.location.origin && (url.pathname === '/confirm' || url.pathname === '/confirm/')

async function keepAsset(req, res) {
  const c = await caches.open(ASSETS)
  await c.put(req, res)
  const keys = await c.keys()
  if (keys.length > ASSETS_MAX) await Promise.all(keys.slice(0, keys.length - ASSETS_MAX).map((k) => c.delete(k)))
}

self.addEventListener('fetch', (event) => {
  const req = event.request
  if (req.method !== 'GET') return
  const url = new URL(req.url)
  // Built scripts and styles have their content hash in the name: a kept copy is always the right one.
  if (url.origin === self.location.origin && url.pathname.startsWith('/_next/static/')) {
    event.respondWith(caches.match(req).then((hit) => hit || fetch(req).then((res) => {
      if (res.ok) { const copy = res.clone(); event.waitUntil(keepAsset(req, copy).catch(() => {})) }
      return res
    })))
    return
  }
  if (req.mode !== 'navigate') return
  if (isAppPage(url)) {
    // Network first; the copy of the last visit only without network; else the offline page.
    event.respondWith(fetch(req).then((res) => {
      if (res.ok && !res.redirected) { const copy = res.clone(); event.waitUntil(caches.open(PAGES).then((c) => c.put('/confirm', copy)).catch(() => {})) }
      return res
    }).catch(() => caches.match('/confirm', { cacheName: PAGES }).then((hit) => hit || caches.match(OFFLINE_URL))))
    return
  }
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
    }
    // renotify needs a tag (a notification without one would fail to show).
    if (p && typeof p.tag === 'string' && p.tag) { options.tag = p.tag; options.renotify = true }
    await self.registration.showNotification(p && typeof p.title === 'string' && p.title ? p.title : 'Sellio Team', options)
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
