// Sellio service worker: makes the dashboard installable and shows a small
// offline page when there is no connection. It never caches API calls or
// private pages: orders and money must always come fresh from the server.
// v2: merchant order notifications (push with payload). Bumping the name also drops the older cache.
// v3: redesigned offline page (no internet / Sellio unavailable, auto-retry, dashboard language and theme).
// v4: offline page hides its button once the connection is back; tabs left open now pick up new workers.
const CACHE = 'sellio-shell-v4'
const OFFLINE_URL = '/offline.html'
const SHELL = [OFFLINE_URL, '/icons/icon-192.png', '/icons/icon-512.png']

self.addEventListener('install', (event) => {
  // Take over at once, even if the offline shell could not be cached: an old worker left in place
  // would show founder text for merchant pushes.
  event.waitUntil(
    // cache: 'reload' skips the browser's HTTP cache, so a new offline page is never replaced by an old copy.
    caches.open(CACHE).then((c) => c.addAll(SHELL.map((u) => new Request(u, { cache: 'reload' })))).catch(() => { /* offline page cached next time */ })
      .then(() => self.skipWaiting())
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      // Only this worker's old caches: the Confirm app's worker (/confirm-sw.js) shares the origin and keeps its own.
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('sellio-shell-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  )
})

self.addEventListener('fetch', (event) => {
  const req = event.request
  // Only page navigations: when offline, show the offline page instead of the browser error.
  if (req.mode !== 'navigate') return
  event.respondWith(fetch(req).catch(() => caches.match(OFFLINE_URL)))
})

// ─── Notifications ───────────────────────────────────────────────────────────
// A push WITH a payload is a merchant order notification (encrypted by the API).
// A push WITHOUT payload is the founder feed: ask the API what to show (unchanged).
// Every push ends with showNotification, even on error: iOS revokes subscriptions after silent pushes.

/** Only a relative path of this site: never «//host», never a full URL. */
function safeLink(link, fallback) {
  return typeof link === 'string' && /^\/(?!\/)[\w\-./?=&%#]*$/.test(link) ? link : fallback
}

function merchantNotification(data) {
  let p = null
  try { p = data.json() } catch (e) { /* unreadable payload: generic notification below */ }
  const title = p && typeof p.title === 'string' && p.title ? p.title : 'Sellio'
  const options = {
    body: p && typeof p.body === 'string' ? p.body : '',
    icon: '/icons/icon-192.png',
    badge: '/icons/icon-192.png',
    data: { link: safeLink(p && p.link, '/orders') },
  }
  if (p && typeof p.tag === 'string' && p.tag) options.tag = p.tag
  return self.registration.showNotification(title, options)
}

async function founderNotification() {
  let item = null
  try {
    const sub = await self.registration.pushManager.getSubscription()
    if (sub) {
      const res = await fetch('/api/push/latest', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ endpoint: sub.endpoint }),
      })
      if (res.ok) item = await res.json()
    }
  } catch (e) { /* show the generic notification below */ }
  await self.registration.showNotification(item?.title || 'Sellio', {
    body: item?.body || 'Jdid f la console Sellio',
    icon: '/icons/icon-192.png',
    badge: '/icons/icon-192.png',
    data: { link: item?.link || '/admin/ops' },
  })
}

self.addEventListener('push', (event) => {
  event.waitUntil((async () => {
    try {
      if (event.data) await merchantNotification(event.data)
      else await founderNotification()
    } catch (e) {
      await self.registration.showNotification('Sellio', { icon: '/icons/icon-192.png', data: { link: '/dashboard' } })
    }
  })())
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const url = safeLink(event.notification.data && event.notification.data.link, '/dashboard')
  event.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
    for (const w of wins) {
      if ('focus' in w) {
        if ('navigate' in w) await w.navigate(url).catch(() => {})
        return w.focus()
      }
    }
    return self.clients.openWindow(url)
  })())
})
