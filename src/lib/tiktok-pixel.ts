// Merchant's TikTok pixels on the public store (<slug>.sellioagency.store), one per ad account (10 at most): one ttq,
// one ttq.load per pixel, so every event reaches every pixel. Works alone (no Events API token: browser only) or as
// the browser half of « pixel + Events API »: Purchase carries the SAME event id as the API's server event (the order
// answer's metaEventId, shared by Meta and TikTok), so TikTok keeps one.
// The API decides (GET /s/<slug> → tiktokPixelIds only for the pixels the merchant turned ON); without one no
// script is loaded and every helper below is a no-op. No imports: tested with `node --test` (tests/tiktok-pixel.test.mjs).

export const TIKTOK_CODE_RE = /^[A-Z0-9]{12,32}$/
export const MAX_TIKTOK_PIXELS = 10
export const TIKTOK_CURRENCY = 'MAD'
const TTP_COOKIE = '_ttp'
/** Our own copy of the ad click id (?ttclid=), for the Events API: TikTok's click window, 30 days. */
const TTCLID_COOKIE = '_sellio_ttclid'
const TTCLID_MAX_AGE_S = 30 * 24 * 60 * 60
const TTCLID_RE = /^[A-Za-z0-9._-]{8,500}$/
const TTP_RE = /^[A-Za-z0-9._-]{8,200}$/
const SDK_URL = 'https://analytics.tiktok.com/i18n/pixel/events.js'
const METHODS = ['page', 'track', 'identify', 'instances', 'debug', 'on', 'off', 'once', 'ready', 'alias', 'group', 'enableCookie', 'disableCookie', 'holdConsent', 'revokeConsent', 'grantConsent']

/**
 * The pixel codes to load, [] = no script at all: only codes the API sent (pixels that are ON), letters and digits
 * only (they are written into a script URL); never in the merchant's preview; only on the store's own address.
 */
export function tiktokToLoad(o: { tiktokPixelIds?: unknown; preview: boolean; onStoreHost: boolean }): string[] {
  if (o.preview || !o.onStoreHost || !Array.isArray(o.tiktokPixelIds)) return []
  return [...new Set(o.tiktokPixelIds.map((x) => String(x ?? '')).filter((c) => TIKTOK_CODE_RE.test(c)))].slice(0, MAX_TIKTOK_PIXELS)
}

function readCookie(cookies: string, name: string): string | null {
  for (const part of cookies.split(';')) {
    const i = part.indexOf('=')
    if (i > 0 && part.slice(0, i).trim() === name) {
      const v = part.slice(i + 1).trim()
      try { return decodeURIComponent(v) || null } catch { return v || null }
    }
  }
  return null
}

/** The ttclid to use: a ?ttclid= in the URL (latest ad click) wins over our cookie. Invalid values are ignored. */
export function currentTtclid(cookieTtclid: string | null, search: string): string | null {
  const fromUrl = String(new URLSearchParams(search).get('ttclid') ?? '').trim()
  if (TTCLID_RE.test(fromUrl)) return fromUrl
  return cookieTtclid && TTCLID_RE.test(cookieTtclid) ? cookieTtclid : null
}

/** ttclid / ttp for the order body. Never put in a URL. */
export function tiktokIds(cookies: string, search: string): { ttclid: string | null; ttp: string | null } {
  const ttp = readCookie(cookies, TTP_COOKIE)
  return { ttclid: currentTtclid(readCookie(cookies, TTCLID_COOKIE), search), ttp: ttp && TTP_RE.test(ttp) ? ttp : null }
}

/**
 * TikTok's properties from the same params the Meta helpers build (productEvent): contents by PRODUCT id, the same
 * ids the Events API sends. One product with num_items → its quantity.
 */
export function tiktokProps(p: { content_ids?: unknown; value?: unknown; num_items?: unknown; content_name?: unknown } = {}): Record<string, unknown> {
  const ids = Array.isArray(p.content_ids) ? [...new Set(p.content_ids.filter((x): x is string => typeof x === 'string' && x !== ''))] : []
  const qty = typeof p.num_items === 'number' && p.num_items > 0 && ids.length === 1 ? p.num_items : undefined
  const name = typeof p.content_name === 'string' && p.content_name ? p.content_name : undefined
  return {
    contents: ids.map((id) => ({ content_id: id, ...(qty !== undefined && { quantity: qty }), ...(name && ids.length === 1 && { content_name: name }) })),
    content_type: 'product', value: Math.round((Number(p.value) || 0) * 100) / 100, currency: TIKTOK_CURRENCY,
  }
}

// ─── Browser ───────────────────────────────────────────────────────────────────────────────────

type Ttq = unknown[] & {
  methods?: string[]; setAndDefer?: (t: Record<string, unknown>, m: string) => void; instance?: (code: string) => unknown
  load?: (code: string, o?: Record<string, unknown>) => void; page?: () => void; track?: (...a: unknown[]) => void
  _i?: Record<string, unknown[] & { _u?: string }>; _t?: Record<string, number>; _o?: Record<string, unknown>
}
type TtWindow = Window & { ttq?: Ttq; TiktokAnalyticsObject?: string; __sellioTiktokIds?: string[] }
const win = (): TtWindow | null => (typeof window === 'undefined' ? null : (window as TtWindow))

/** True once this page loaded the merchant's TikTok pixels (installTtq). */
export const tiktokActive = () => { const w = win(); return !!w?.__sellioTiktokIds?.length && !!w.ttq && typeof w.ttq.track === 'function' }

/**
 * TikTok's base code (the ttq queue, as in TikTok's own snippet), then one ttq.load per pixel and the first
 * page view. Idempotent: true only the first time. Called before the page's own effects (see TikTokPixel.tsx).
 */
export function installTtq(codes: string[]): boolean {
  const w = win()
  const list = [...new Set(codes.filter((c) => TIKTOK_CODE_RE.test(c)))].slice(0, MAX_TIKTOK_PIXELS)
  if (!w || !list.length || w.__sellioTiktokIds) return false
  if (!w.ttq) {
    w.TiktokAnalyticsObject = 'ttq'
    const ttq = [] as unknown as Ttq
    ttq.methods = METHODS
    ttq.setAndDefer = (t, m) => { t[m] = (...args: unknown[]) => { (t as unknown as unknown[]).push([m, ...args]) } }
    for (const m of METHODS) ttq.setAndDefer(ttq as unknown as Record<string, unknown>, m)
    ttq.instance = (code: string) => {
      const e = ttq._i?.[code] ?? []
      for (const m of METHODS) ttq.setAndDefer!(e as unknown as Record<string, unknown>, m)
      return e
    }
    ttq.load = (code: string, o?: Record<string, unknown>) => {
      ttq._i = ttq._i ?? {}; ttq._i[code] = []; ttq._i[code]._u = SDK_URL
      ttq._t = ttq._t ?? {}; ttq._t[code] = Date.now()
      ttq._o = ttq._o ?? {}; ttq._o[code] = o ?? {}
      const s = document.createElement('script')
      s.async = true
      s.src = `${SDK_URL}?sdkid=${code}&lib=ttq`
      document.head.appendChild(s)
    }
    w.ttq = ttq
  }
  w.__sellioTiktokIds = list
  for (const code of list) w.ttq.load!(code)
  // Landing from a TikTok ad (?ttclid=): kept for the order placed on a later page (Events API matching).
  try {
    const existing = readCookie(document.cookie, TTCLID_COOKIE)
    const ttclid = currentTtclid(existing, location.search)
    if (ttclid && ttclid !== existing) document.cookie = `${TTCLID_COOKIE}=${encodeURIComponent(ttclid)}; path=/; max-age=${TTCLID_MAX_AGE_S}; SameSite=Lax; Secure`
  } catch { /* cookies disabled */ }
  return true
}

/** ttq.page(): a page view to every pixel. No TikTok pixel on this page → nothing. */
export function ttPage(): void {
  if (!tiktokActive()) return
  try { win()!.ttq!.page!() } catch { /* never breaks the page */ }
}

/** ttq.track(…), to every pixel. `eventId` = TikTok's event_id (deduplication with the Events API). */
export function ttTrack(event: 'ViewContent' | 'AddToCart' | 'InitiateCheckout' | 'Purchase', props: Record<string, unknown>, eventId?: string): void {
  if (!tiktokActive()) return
  try { win()!.ttq!.track!(event, props, ...(eventId ? [{ event_id: eventId }] : [])) } catch { /* never breaks the page */ }
}

/**
 * After POST /s/<slug>/orders answered ok: Purchase with the API's event id (the same id the Events API sends).
 * No id in the answer (no pixel ON, blacklisted customer's order, older API) → nothing fires.
 */
export function ttTrackPurchase(answer: { metaEventId?: unknown; total?: unknown }, props: Record<string, unknown>): boolean {
  const id = typeof answer.metaEventId === 'string' && /^purchase_[0-9a-f-]{36}$/.test(answer.metaEventId) ? answer.metaEventId : null
  if (!id || !tiktokActive()) return false
  ttTrack('Purchase', { ...props, ...(typeof answer.total === 'number' && { value: Math.round(answer.total * 100) / 100 }) }, id)
  return true
}

/** Extra fields of POST /s/<slug>/orders when a TikTok pixel is on (eventSourceUrl: the page, as with Meta): {} otherwise. */
export function tiktokAttribution(): { ttclid?: string; ttp?: string; eventSourceUrl?: string } {
  if (!tiktokActive()) return {}
  const { ttclid, ttp } = tiktokIds(document.cookie, location.search)
  return { ...(ttclid && { ttclid }), ...(ttp && { ttp }), eventSourceUrl: location.href }
}
