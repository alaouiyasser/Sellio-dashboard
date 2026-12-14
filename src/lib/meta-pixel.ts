// Merchant's Meta pixels on the public store (<slug>.sellioagency.store), one per ad account (10 at most): one fbq,
// one init per pixel, so every track() reaches every pixel with the same event id. Works alone (merchant without a Conversions
// API token: browser only) or as the browser half of « pixel + Conversions API »: every event the API also sends
// (Purchase) carries the SAME event id, so Meta keeps one. Purchase always uses the API's event id, stored on the order.
// The API decides (GET /s/<slug> → metaPixelIds only for the pixels the merchant turned ON); without one no
// script is loaded and every helper below is a no-op. No imports: tested with `node --test` (src/lib/meta-pixel.test.ts).

export const PIXEL_ID_RE = /^\d{8,20}$/
export const MAX_PIXELS = 10
export const PIXEL_CURRENCY = 'MAD'
const FBC_COOKIE = '_fbc'
const FBP_COOKIE = '_fbp'
const FBC_MAX_AGE_S = 90 * 24 * 60 * 60

/**
 * The pixel ids to load, [] = no script at all.
 * - only ids the API sent (the merchant's pixels that are ON), digits only (they are written into a script);
 *   metaPixelIds (several ad accounts) or, from an older API, metaPixelId alone;
 * - never in the merchant's preview (a draft store must not count as traffic);
 * - only on the store's own address: on the dashboard host the cookies and the page URL would be the dashboard's.
 */
export function pixelsToLoad(o: { metaPixelIds?: unknown; metaPixelId?: string | null; preview: boolean; onStoreHost: boolean }): string[] {
  if (o.preview || !o.onStoreHost) return []
  const raw = Array.isArray(o.metaPixelIds) ? o.metaPixelIds : [o.metaPixelId]
  return [...new Set(raw.map((x) => String(x ?? '')).filter((id) => PIXEL_ID_RE.test(id)))].slice(0, MAX_PIXELS)
}

/** The first pixel to load, or null (pixelsToLoad with one id). */
export function pixelToLoad(o: { metaPixelId?: string | null; preview: boolean; onStoreHost: boolean }): string | null {
  return pixelsToLoad(o)[0] ?? null
}

/** Meta's format for a click id taken from the URL: fb.1.<ms timestamp>.<fbclid>. */
export function fbcFromFbclid(fbclid: string | null | undefined, now = Date.now()): string | null {
  const v = String(fbclid ?? '').trim()
  return /^[A-Za-z0-9_-]{1,500}$/.test(v) ? `fb.1.${now}.${v}` : null
}

export function readCookie(cookies: string, name: string): string | null {
  for (const part of cookies.split(';')) {
    const i = part.indexOf('=')
    if (i > 0 && part.slice(0, i).trim() === name) {
      const v = part.slice(i + 1).trim()
      try { return decodeURIComponent(v) || null } catch { return v || null }
    }
  }
  return null
}

/**
 * The _fbc to use. A ?fbclid= in the URL is the latest ad click and always wins: a fresh fb.1.<ms>.<fbclid>, except
 * when the _fbc cookie already carries that same fbclid (a reload or a later page: its first timestamp is kept).
 * No fbclid in the URL → the existing _fbc cookie.
 */
export function currentFbc(cookieFbc: string | null, search: string, now = Date.now()): string | null {
  const fbclid = new URLSearchParams(search).get('fbclid')
  const fresh = fbcFromFbclid(fbclid, now)
  if (!fresh) return cookieFbc
  return cookieFbc && cookieFbc.split('.').slice(3).join('.') === fbclid ? cookieFbc : fresh
}

/** fbp / fbc for the order body (fbc: see currentFbc). Never put in a URL. */
export function attributionIds(cookies: string, search: string, now = Date.now()): { fbp: string | null; fbc: string | null } {
  return { fbp: readCookie(cookies, FBP_COOKIE), fbc: currentFbc(readCookie(cookies, FBC_COOKIE), search, now) }
}

// ─── Browser ───────────────────────────────────────────────────────────────────────────────────

type Fbq = ((...args: unknown[]) => void) & { callMethod?: (...a: unknown[]) => void; queue?: unknown[]; push?: unknown; loaded?: boolean; version?: string }
type PixelWindow = Window & { fbq?: Fbq; _fbq?: Fbq; __sellioPixelId?: string; __sellioPixelIds?: string[] }
const win = (): PixelWindow | null => (typeof window === 'undefined' ? null : (window as PixelWindow))

/** True once this page loaded the merchant's pixel (installFbq). */
export const pixelActive = () => { const w = win(); return !!w?.__sellioPixelId && typeof w.fbq === 'function' }

/**
 * Meta's base code (the fbq queue + fbevents.js), then one init per pixel. Idempotent: true only the first time, so
 * the caller fires the first PageView once (it reaches every inited pixel). Called before the page's own effects
 * (see MetaPixel.tsx).
 */
export function installFbq(pixelIds: string | string[]): boolean {
  const w = win()
  const ids = [...new Set((Array.isArray(pixelIds) ? pixelIds : [pixelIds]).filter((id) => PIXEL_ID_RE.test(id)))].slice(0, MAX_PIXELS)
  if (!w || !ids.length || w.__sellioPixelId) return false
  if (!w.fbq) {
    const n: Fbq = function (...args: unknown[]) { if (n.callMethod) n.callMethod(...args); else n.queue!.push(args) }
    n.push = n; n.loaded = true; n.version = '2.0'; n.queue = []
    w.fbq = n
    if (!w._fbq) w._fbq = n
    const s = document.createElement('script')
    s.async = true
    s.src = 'https://connect.facebook.net/en_US/fbevents.js'
    document.head.appendChild(s)
  }
  w.__sellioPixelId = ids[0]
  w.__sellioPixelIds = ids
  for (const id of ids) w.fbq!('init', id)
  // Landing from an ad (?fbclid=): this click replaces any older _fbc (another ad, another store), 90 days like Meta.
  try {
    const existing = readCookie(document.cookie, FBC_COOKIE)
    const fbc = currentFbc(existing, location.search)
    if (fbc && fbc !== existing) document.cookie = `${FBC_COOKIE}=${encodeURIComponent(fbc)}; path=/; max-age=${FBC_MAX_AGE_S}; SameSite=Lax; Secure`
  } catch { /* cookies disabled */ }
  return true
}

/** fbq('track', …), to every pixel of the page. No pixel on this page → nothing. `eventId` = Meta's eventID (deduplication with the API). */
export function track(event: 'PageView' | 'ViewContent' | 'AddToCart' | 'InitiateCheckout' | 'Purchase', params?: Record<string, unknown>, eventId?: string): void {
  if (!pixelActive()) return
  try { win()!.fbq!('track', event, params ?? {}, ...(eventId ? [{ eventID: eventId }] : [])) } catch { /* never breaks the page */ }
}

/**
 * After POST /s/<slug>/orders answered ok (a duplicate answer too): Purchase with the API's event id, the same id the
 * API sends by CAPI. No id in the answer (pixel off, blacklisted customer's order, older API) → nothing fires.
 */
export function trackPurchase(answer: { metaEventId?: unknown; total?: unknown }, contentIds: Array<string | null | undefined>, fallbackValue: number, numItems: number): boolean {
  const id = typeof answer.metaEventId === 'string' && /^purchase_[0-9a-f-]{36}$/.test(answer.metaEventId) ? answer.metaEventId : null
  if (!id || !pixelActive()) return false
  track('Purchase', productEvent(contentIds, typeof answer.total === 'number' ? answer.total : fallbackValue, numItems), id)
  return true
}

/** Extra fields of POST /s/<slug>/orders when the pixel is on: {} otherwise (the API ignores them without a pixel anyway). */
export function orderAttribution(): { fbp?: string; fbc?: string; eventSourceUrl?: string } {
  if (!pixelActive()) return {}
  const { fbp, fbc } = attributionIds(document.cookie, location.search)
  return { ...(fbp && { fbp }), ...(fbc && { fbc }), eventSourceUrl: location.href }
}

/** content_ids / contents by PRODUCT id: the same ids the API sends to Meta. */
export function productEvent(ids: Array<string | null | undefined>, value: number, numItems?: number): Record<string, unknown> {
  const contentIds = [...new Set(ids.filter((x): x is string => !!x))]
  return {
    content_ids: contentIds, content_type: 'product', value: Math.round((Number(value) || 0) * 100) / 100, currency: PIXEL_CURRENCY,
    ...(numItems !== undefined && { num_items: numItems }),
  }
}
