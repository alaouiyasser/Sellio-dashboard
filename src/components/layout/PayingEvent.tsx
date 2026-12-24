'use client'
// Invisible: when the founder marked this merchant « Payant », his browser sends the one Purchase of Sellio's own
// Meta pixel (lib/paying-event.ts). For everybody else: one small question to the API per half hour, no pixel.
import { useEffect } from 'react'
import { usePathname } from 'next/navigation'
import { authFetch } from '@/lib/api-fetch'
import { API_BASE } from '@/lib/auth-client'
import { PIXEL_ID_RE, installFbq } from '@/lib/meta-pixel'
import { SELLIO_PIXEL_ID } from '@/lib/sellio-pixel'
import { CHECK_KEY, cleanPage, dueCheck, sendWaitingPurchase } from '@/lib/paying-event'

type Fbq = ((...a: unknown[]) => void) & { callMethod?: unknown }
const clean = () => cleanPage(window.location, document.referrer)
const fbq = () => (window as unknown as { fbq?: Fbq }).fbq

async function call<T>(path: string, body?: unknown): Promise<T> {
  const res = await authFetch(`${API_BASE}/api/billing/paying-event${path}`, body === undefined ? {} : {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), keepalive: true,
  })
  const j = (await res.json().catch(() => null)) as { success?: boolean; data?: T } | null
  if (!res.ok || !j?.success) throw new Error(`paying-event ${res.status}`)
  return j.data as T
}

let running = false
async function check(): Promise<void> {
  if (running || !PIXEL_ID_RE.test(SELLIO_PIXEL_ID) || !clean() || fbq()) return
  try {
    if (!dueCheck(sessionStorage.getItem(CHECK_KEY), Date.now())) return
    sessionStorage.setItem(CHECK_KEY, String(Date.now()))
  } catch { return }                                    // no storage: it could ask on every page
  running = true
  const seen: string[] = []
  let observer: PerformanceObserver | null = null
  try {
    await sendWaitingPurchase({
      pending: () => call(''),
      claim: () => call('/claim', {}),
      report: (r) => call('/result', r),
      // The page may have changed while the API answered: a page with a customer's id in its address is never sent to Meta.
      install: (matching, onScriptError) => {
        if (!clean() || fbq()) return false
        // An observer, not performance.getEntries: that list stops at 250 requests on a tab left open.
        observer = new PerformanceObserver((l) => { for (const e of l.getEntries()) seen.push(e.name) })
        observer.observe({ type: 'resource' })
        return installFbq(SELLIO_PIXEL_ID, { quiet: true, matching, onScriptError })
      },
      clean,
      scriptReady: () => typeof fbq()?.callMethod === 'function',
      fire: (params, options) => fbq()!('track', 'Purchase', params, options),
      requests: () => seen,
      wait: (ms) => new Promise((r) => setTimeout(r, ms)),
    })
  } finally { running = false; (observer as PerformanceObserver | null)?.disconnect() }
}

export default function PayingEvent() {
  const pathname = usePathname()
  // A few seconds after the page: never in the way of the merchant's own data.
  useEffect(() => {
    const t = setTimeout(() => { void check() }, 3000)
    return () => clearTimeout(t)
  }, [pathname])
  return null
}
