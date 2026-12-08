'use client'
// Anonymous visit beacon (src/lib/store-visits.ts). Rendered by StoreShell only on <slug>.sellioagency.store,
// outside the merchant's preview. One beacon on the first page, one per client-side navigation (StoreShell stays
// mounted), sent when the browser is idle. Not run on prefetches (no JS) and waits while the page is prerendered.
import { useEffect, useRef } from 'react'
import { usePathname } from 'next/navigation'
import { fromAd, ownerDevice, sendVisit, visitOf } from '@/lib/store-visits'

export default function StoreVisitBeacon({ slug }: { slug: string }) {
  const pathname = usePathname()
  const owner = useRef<boolean | null>(null)
  const landingFromAd = useRef<boolean | null>(null)

  useEffect(() => {
    if (owner.current === null) {
      let storage: Storage | null = null
      try { storage = window.localStorage } catch { storage = null }
      const o = ownerDevice(window.location.href, storage)
      owner.current = o.owner
      if (o.cleanHref) { try { window.history.replaceState(window.history.state, '', o.cleanHref) } catch { /* ignore */ } }
      landingFromAd.current = fromAd(window.location.search)
    }
    if (owner.current) return

    const page = visitOf(pathname)
    let cancelled = false
    const send = () => {
      if (cancelled) return
      // Only the landing page carries the ad flag (the API keeps it per visitor-day).
      const body = { ...page, fromAd: !!landingFromAd.current }
      landingFromAd.current = false
      sendVisit(slug, body)
    }
    const fire = () => {
      if (cancelled) return
      const w = window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number }
      if (w.requestIdleCallback) w.requestIdleCallback(send, { timeout: 3000 })
      else setTimeout(send, 1000)
    }
    const doc = document as Document & { prerendering?: boolean }
    if (doc.prerendering) {
      doc.addEventListener('prerenderingchange', fire, { once: true })
      return () => { cancelled = true; doc.removeEventListener('prerenderingchange', fire) }
    }
    fire()
    return () => { cancelled = true }
  }, [pathname, slug])

  return null
}
