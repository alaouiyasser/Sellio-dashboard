'use client'

import { useEffect } from 'react'
import { storeSlugFromHost } from '@/lib/storefront-host'
import { keepWorkerFresh } from '@/lib/sw-update'

/** Registers the service worker that makes Sellio installable (production only). */
export default function PwaRegister() {
  useEffect(() => {
    if (process.env.NODE_ENV !== 'production') return
    if (!('serviceWorker' in navigator)) return
    // Public stores are not the Sellio app: no service worker, no offline « Sellio » page for buyers.
    if (storeSlugFromHost(location.host) || location.pathname.startsWith('/storefront')) return
    // The confirmation app registers its own worker (/confirm-sw.js, scope /confirm): its own icon and notifications.
    if (location.pathname === '/confirm' || location.pathname.startsWith('/confirm/')) return
    // updateViaCache 'none': the update check never reads /sw.js from the HTTP cache.
    let stop: (() => void) | null = null
    let gone = false
    navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' })
      .then((reg) => { if (!gone) stop = keepWorkerFresh(reg) })
      .catch(() => { /* not critical */ })
    return () => { gone = true; stop?.() }
  }, [])
  return null
}
