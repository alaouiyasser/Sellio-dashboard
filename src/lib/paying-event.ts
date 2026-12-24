// The Purchase of Sellio's OWN Meta pixel, sent by the merchant's browser after the founder marked him « Payant »
// (API: modules/sellio-ads/merchant-paying.ts). No Conversions API token exists, so this browser is the only sender.
//
// Order matters: 1. ask the API (nothing waiting for almost everybody) → 2. load the pixel → 3. only once it is ready,
// claim it (one tab wins) → 4. fire → 5. look for the request that leaves → 6. report. A blocked pixel is known before
// the claim, so nothing is lost: the next visit tries again. Fired but not seen → the founder decides, never a silent
// second Purchase. No imports: tested in tests/paying-event.test.mjs with a fake browser.

export const CHECK_KEY = 'sellio_paying_check'
/** One question to the API per tab and half hour. */
export const CHECK_EVERY_MS = 30 * 60_000
export const PAYING_HOST = 'app.sellioagency.com'

type Claim = { eventId: string; value: number; currency: string; claimToken: string } | null
/** released: claimed, but not fired (the merchant moved to a page whose address must not reach Meta): it waits again. */
export type Outcome = 'sent' | 'unsure' | 'blocked' | 'released'
export interface PayingDeps {
  pending: () => Promise<{ pending: boolean; matching?: Record<string, string> }>
  claim: () => Promise<Claim>
  report: (r: { outcome: Outcome; claimToken?: string }) => Promise<unknown>
  /** Loads the pixel quietly; false when one is already on the page. */
  install: (matching: Record<string, string>, onScriptError: () => void) => boolean
  /** The address on screen right now may reach Meta (cleanPage). */
  clean: () => boolean
  /** Meta's script took over the queue. */
  scriptReady: () => boolean
  fire: (params: { value: number; currency: string }, options: { eventID: string }) => void
  /** Addresses requested by the page since the pixel was loaded. */
  requests: () => string[]
  wait: (ms: number) => Promise<void>
}

/** Pages whose address says nothing about the merchant's customers: one plain word (/dashboard, /orders…). Meta receives the address. */
export function cleanPage(l: { hostname: string; pathname: string; search: string; hash: string }, referrer = ''): boolean {
  const plain = (x: { pathname: string; search: string; hash: string }) => /^\/([a-z][a-z-]*\/?)?$/.test(x.pathname) && x.search === '' && x.hash === ''
  if (l.hostname !== PAYING_HOST || !plain(l)) return false
  // Meta also receives where the page was opened from: same rule for our own pages, other sites give their address only.
  try { const r = new URL(referrer); return r.hostname !== PAYING_HOST || plain(r) } catch { return true }
}

/** Not asked in this tab for half an hour. */
export function dueCheck(last: string | null, now: number): boolean {
  const at = Number(last)
  return !last || !Number.isFinite(at) || at > now || now - at >= CHECK_EVERY_MS
}

/** Meta's event request for a Purchase (GET with ev=Purchase, or a POST whose address has no event name). */
export function isPurchaseRequest(url: string): boolean {
  let u: URL
  try { u = new URL(url) } catch { return false }
  if (!/(^|\.)facebook\.com$/.test(u.hostname) || !/^\/tr\/?$/.test(u.pathname)) return false
  const ev = u.searchParams.get('ev')
  return ev === null || ev === 'Purchase'
}

const READY_TRIES = 40, SEEN_TRIES = 32, STEP_MS = 250

/** Runs the whole exchange once. null: nothing to send, or not possible on this page. Never throws. */
export async function sendWaitingPurchase(d: PayingDeps): Promise<Outcome | null> {
  try {
    const p = await d.pending()
    if (!p.pending) return null
    let failed = false
    if (!d.install(p.matching ?? {}, () => { failed = true })) return null
    for (let i = 0; i < READY_TRIES && !failed && !d.scriptReady(); i++) await d.wait(STEP_MS)
    if (failed || !d.scriptReady()) { await d.report({ outcome: 'blocked' }); return 'blocked' }
    if (!d.clean()) return null
    const c = await d.claim()
    if (!c) return null
    if (!d.clean()) { await d.report({ outcome: 'released', claimToken: c.claimToken }); return 'released' }
    const before = d.requests().length
    let outcome: Outcome = 'unsure'
    try {
      d.fire({ value: c.value, currency: c.currency }, { eventID: c.eventId })
      for (let i = 0; i < SEEN_TRIES; i++) {
        await d.wait(STEP_MS)
        if (d.requests().slice(before).some(isPurchaseRequest)) { outcome = 'sent'; break }
      }
    } catch { /* unsure: the founder checks */ }
    await d.report({ outcome, claimToken: c.claimToken })
    return outcome
  } catch { return null }
}
