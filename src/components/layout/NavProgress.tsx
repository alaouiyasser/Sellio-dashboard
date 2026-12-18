'use client'
// Neon-blue bar at the very top of the dashboard while a page loads: starts on a link click to another page,
// trickles towards 90 %, fills and fades out once the new page is shown (pathname or query changed).
// Pure parts in lib/nav-progress.ts. Hidden from screen readers (the page title already changes).
import { useEffect, useRef, useState } from 'react'
import { usePathname, useSearchParams } from 'next/navigation'
import { startsNavigation, trickle } from '@/lib/nav-progress'

type Phase = 'idle' | 'loading' | 'done'

export default function NavProgress() {
  const pathname = usePathname()
  const search = useSearchParams()
  const [phase, setPhase] = useState<Phase>('idle')
  const [p, setP] = useState(0)
  const timer = useRef<ReturnType<typeof setInterval> | null>(null)
  const safety = useRef<ReturnType<typeof setTimeout> | null>(null)
  const loading = useRef(false)

  const stopTimers = () => {
    if (timer.current) clearInterval(timer.current)
    if (safety.current) clearTimeout(safety.current)
    timer.current = null; safety.current = null
  }
  const finish = () => {
    if (!loading.current) return
    loading.current = false
    stopTimers()
    setP(1); setPhase('done')
    safety.current = setTimeout(() => { setPhase('idle'); setP(0) }, 420)
  }

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      const a = (e.target as Element | null)?.closest?.('a')
      if (!a) return
      const go = startsNavigation({
        href: a.getAttribute('href'), target: a.getAttribute('target'), download: a.hasAttribute('download'), button: e.button,
        meta: e.metaKey, ctrl: e.ctrlKey, shift: e.shiftKey, alt: e.altKey, defaultPrevented: e.defaultPrevented,
      }, { origin: location.origin, pathname: location.pathname, search: location.search })
      if (!go) return
      stopTimers()
      loading.current = true
      setPhase('loading'); setP(0.08)
      timer.current = setInterval(() => setP((x) => trickle(x)), 220)
      // Never stuck: a navigation that does not happen (blocked, same page) ends the bar after 12 s.
      safety.current = setTimeout(finish, 12000)
    }
    // Bubble phase: a handler that cancels the click (preventDefault) runs first and the bar does not start.
    document.addEventListener('click', onClick)
    return () => { document.removeEventListener('click', onClick); stopTimers() }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  // The new page is shown.
  useEffect(() => { finish() }, [pathname, search]) // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div aria-hidden className="nav-progress" data-phase={phase}>
      <div className="nav-progress-bar" style={{ transform: `scaleX(${p})` }} />
    </div>
  )
}
