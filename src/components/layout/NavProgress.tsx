'use client'
// Neon-blue bar at the very top of the dashboard while a page loads.
// Starts on a click on a link to another page (capture phase: Next's <Link> cancels the click with
// preventDefault() for its client-side navigation, so a bubbling listener never saw it — the bar never showed,
// Dec 19 fix), then stays until the new page is shown AND the data that page asks for has arrived (the fetch
// calls started while the bar runs), so it matches what the merchant waits for. Shown at least 350 ms, never
// more than 12 s. Pure parts in lib/nav-progress.ts. Hidden from screen readers (the page title changes).
import { useEffect, useRef, useState } from 'react'
import { usePathname, useSearchParams } from 'next/navigation'
import { MIN_VISIBLE_MS, startsNavigation, trickle } from '@/lib/nav-progress'

type Phase = 'idle' | 'loading' | 'done'

/** Fetch calls in flight that started while the bar runs (window.fetch is wrapped once per tab). */
const tracker = { active: 0, listening: false, onIdle: null as null | (() => void) }
let wrapped = false
function wrapFetch() {
  if (wrapped || typeof window === 'undefined') return
  wrapped = true
  const original = window.fetch.bind(window)
  window.fetch = (...args: Parameters<typeof fetch>) => {
    if (!tracker.listening) return original(...args)
    tracker.active++
    return original(...args).finally(() => {
      tracker.active = Math.max(0, tracker.active - 1)
      if (tracker.active === 0) tracker.onIdle?.()
    })
  }
}

export default function NavProgress() {
  const pathname = usePathname()
  const search = useSearchParams()
  const [phase, setPhase] = useState<Phase>('idle')
  const [p, setP] = useState(0)
  const timer = useRef<ReturnType<typeof setInterval> | null>(null)
  const safety = useRef<ReturnType<typeof setTimeout> | null>(null)
  const settle = useRef<ReturnType<typeof setTimeout> | null>(null)
  const startedAt = useRef(0)
  const loading = useRef(false)
  const routeShown = useRef(true)

  const clear = () => {
    for (const r of [safety, settle]) { if (r.current) clearTimeout(r.current); r.current = null }
    if (timer.current) clearInterval(timer.current)
    timer.current = null
  }
  const finish = () => {
    if (!loading.current) return
    loading.current = false
    tracker.listening = false; tracker.onIdle = null; tracker.active = 0
    clear()
    setP(1); setPhase('done')
    safety.current = setTimeout(() => { setPhase('idle'); setP(0) }, 450)
  }
  /** Done once the new page is shown and its requests are back (a short pause lets the next ones start). */
  const maybeFinish = () => {
    if (!loading.current || !routeShown.current || tracker.active > 0) return
    if (settle.current) clearTimeout(settle.current)
    const wait = Math.max(160, MIN_VISIBLE_MS - (Date.now() - startedAt.current))
    settle.current = setTimeout(() => { if (tracker.active === 0) finish() }, wait)
  }
  const start = () => {
    clear()
    loading.current = true; routeShown.current = false; startedAt.current = Date.now()
    tracker.listening = true; tracker.active = 0; tracker.onIdle = maybeFinish
    setPhase('loading'); setP(0.12)
    timer.current = setInterval(() => setP((x) => trickle(x)), 200)
    safety.current = setTimeout(finish, 12000)
  }

  useEffect(() => {
    wrapFetch()
    const onClick = (e: MouseEvent) => {
      const a = (e.target as Element | null)?.closest?.('a')
      if (!a) return
      const go = startsNavigation({
        href: a.getAttribute('href'), target: a.getAttribute('target'), download: a.hasAttribute('download'), button: e.button,
        meta: e.metaKey, ctrl: e.ctrlKey, shift: e.shiftKey, alt: e.altKey, defaultPrevented: false,
      }, { origin: location.origin, pathname: location.pathname, search: location.search })
      if (go) start()
    }
    // Capture: runs before React's handlers (Next's <Link> calls preventDefault on the click).
    document.addEventListener('click', onClick, true)
    // Back / forward buttons.
    const onPop = () => start()
    window.addEventListener('popstate', onPop)
    return () => { document.removeEventListener('click', onClick, true); window.removeEventListener('popstate', onPop); clear() }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  // The new page is shown: the bar now waits for the page's own requests.
  useEffect(() => {
    routeShown.current = true
    maybeFinish()
    // A request that never ends (a stream, a long poll) never keeps the bar more than 4 s after the page shows.
    if (!loading.current) return
    const cap = setTimeout(finish, 4000)
    return () => clearTimeout(cap)
  }, [pathname, search]) // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div aria-hidden className="nav-progress" data-phase={phase}>
      <div className="nav-progress-bar" style={{ transform: `scaleX(${p})` }} />
    </div>
  )
}
