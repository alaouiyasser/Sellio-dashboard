// Lot A of the public store: announcement bar, social links, search, free-delivery progress, city policy of the
// checkout and the thank-you summary. Same shapes and defaults as the API
// (sellio/apps/api/src/modules/store-builder/store-builder.ts, shipping-fees/shipping-config.ts):
// a store without a setting (older API, SQL not run yet) gets the default. No imports: tested with
// `node --test` (tests/store-extras.test.mjs).

// ─── Announcement bar (stores.announcement) ─────────────────────────────────

export const ANNOUNCEMENT_MAX = 120
export interface Announcement { enabled: boolean; text: string; link: string | null }
export const ANNOUNCEMENT_DEFAULT: Announcement = { enabled: false, text: '', link: null }

const oneLine = (v: unknown, max: number) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max)

/** https URL or a path of the store ("/products/x"); anything else → null (never a javascript: link). */
export function announcementLink(v: unknown): string | null {
  const s = String(v ?? '').trim()
  if (!s || s.length > 300) return null
  if (/^\/(?!\/)[\w\-./?=&%#]*$/.test(s)) return s
  try {
    const u = new URL(s)
    return u.protocol === 'https:' && !!u.hostname && !u.username && !u.password ? u.toString() : null
  } catch { return null }
}

export function announcementOf(v: unknown): Announcement {
  const o = v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {}
  const text = typeof o.text === 'string' ? oneLine(o.text, ANNOUNCEMENT_MAX) : ''
  return { enabled: o.enabled === true && text.length > 0, text, link: announcementLink(o.link) }
}

/** Where the bar's link goes: a store path is prefixed with the store's base ("" on <slug>.sellioagency.store). */
export function announcementHref(a: Announcement, base: string): { href: string; external: boolean } | null {
  if (!a.link) return null
  return a.link.startsWith('/') ? { href: `${base}${a.link}`, external: false } : { href: a.link, external: true }
}

// ─── Social links (stores.social) ────────────────────────────────────────────

export const SOCIAL_NETWORKS = ['instagram', 'tiktok', 'facebook'] as const
export type SocialNetwork = (typeof SOCIAL_NETWORKS)[number]
export type Social = Record<SocialNetwork, string | null>
export const SOCIAL_LABELS: Record<SocialNetwork, string> = { instagram: 'Instagram', tiktok: 'TikTok', facebook: 'Facebook' }
const SOCIAL_HOSTS: Record<SocialNetwork, string[]> = { instagram: ['instagram.com'], tiktok: ['tiktok.com'], facebook: ['facebook.com', 'fb.com'] }

/** A stored link is shown only when it is https on the network's own domain (the API checks it too). */
export function socialLinkOk(network: SocialNetwork, v: unknown): string | null {
  if (typeof v !== 'string' || v.length > 200) return null
  try {
    const u = new URL(v)
    const host = u.hostname.toLowerCase()
    return u.protocol === 'https:' && !u.username && !u.password && u.pathname.length > 1
      && SOCIAL_HOSTS[network].some((d) => host === d || host.endsWith(`.${d}`)) ? u.toString() : null
  } catch { return null }
}

export function socialOf(v: unknown): Social {
  const o = v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {}
  return { instagram: socialLinkOk('instagram', o.instagram), tiktok: socialLinkOk('tiktok', o.tiktok), facebook: socialLinkOk('facebook', o.facebook) }
}

/**
 * What the merchant typed → the profile URL the API will save, or null (same rule as socialUrl in the API):
 * a URL on the network's domain (http → https, scheme optional), or « @name » / « name » (TikTok keeps the @).
 */
export function socialUrlFromInput(network: SocialNetwork, raw: string): string | null {
  const s = String(raw ?? '').trim()
  if (!s || s.length > 200) return null
  const h = /^@?([A-Za-z0-9._]{1,60})$/.exec(s)
  if (h && (s.startsWith('@') || !s.includes('.'))) return network === 'tiktok' ? `https://www.tiktok.com/@${h[1]}` : `https://www.${network}.com/${h[1]}`
  let u: URL
  try { u = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(s) ? s : `https://${s}`) } catch { return null }
  if ((u.protocol !== 'https:' && u.protocol !== 'http:') || u.username || u.password || u.port) return null
  u.protocol = 'https:'
  return socialLinkOk(network, u.toString())
}

export const socialLinks = (s: Social) => SOCIAL_NETWORKS.filter((n) => s[n]).map((n) => ({ network: n, url: s[n]!, label: SOCIAL_LABELS[n] }))

// ─── Search ──────────────────────────────────────────────────────────────────

/** Lower case, no accents, Arabic letters unified, punctuation → spaces: what a search compares. */
export function searchKey(s: string): string {
  return String(s ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f\u064b-\u0655\u0670\u0640]/g, '')
    .replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه')
    .replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
}

/**
 * Does a product match what the buyer typed? Every word must be found (start of a word) in its name, reference,
 * category or option values. Empty query → everything.
 */
export function matchesSearch(fields: Array<string | null | undefined>, query: string): boolean {
  const words = searchKey(query).split(' ').filter(Boolean)
  if (!words.length) return true
  const hay = ` ${fields.map((f) => searchKey(f ?? '')).filter(Boolean).join(' ')}`
  return words.every((w) => hay.includes(` ${w}`))
}

// ─── Free delivery progress (POST /s/<slug>/shipping-quote: subtotal, freeThreshold) ─────────

export type FreeShippingProgress = { state: 'left'; left: number; pct: number } | { state: 'reached' } | null

/** null = no threshold set (nothing shown). Amounts in DH, compared in centimes like the API. */
export function freeShippingProgress(threshold: number | null | undefined, subtotal: number): FreeShippingProgress {
  const t = Math.round(Number(threshold) * 100), s = Math.round((Number(subtotal) || 0) * 100)
  if (!Number.isFinite(t) || t <= 0 || threshold === null || threshold === undefined) return null
  if (s >= t) return { state: 'reached' }
  return { state: 'left', left: (t - s) / 100, pct: Math.max(0, Math.min(100, Math.round((s / t) * 100))) }
}

/**
 * « Ajoutez encore N produits pour la livraison gratuite »: only when the merchant set « gratuite à partir de N
 * produits », the cart has fewer units and delivery is not already free. null = nothing to say.
 */
export function freeItemsLeft(q: { freeMinItems?: number | null; items?: number | null; freeShipping?: boolean } | null | undefined): number | null {
  const min = Number(q?.freeMinItems), have = Number(q?.items)
  if (!q || q.freeShipping || !Number.isInteger(min) || min < 2 || !Number.isInteger(have) || have < 1 || have >= min) return null
  return min - have
}

// ─── City policy of the checkout (GET /s/<slug> → shipping) ──────────────────

/** null = any city may order (today's behaviour). Otherwise only these cities (the merchant's zones). */
export interface CityRule { zones: Array<{ key: string; name: string }> }

export function cityRuleOf(v: unknown): CityRule | null {
  const o = v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null
  if (!o || o.acceptOtherCities !== false || !Array.isArray(o.zones)) return null
  const zones = o.zones
    .map((z) => (z && typeof z === 'object' ? z as Record<string, unknown> : {}))
    .filter((z) => typeof z.key === 'string' && z.key && typeof z.name === 'string' && z.name)
    .map((z) => ({ key: z.key as string, name: z.name as string }))
  return zones.length ? { zones } : null
}

// ─── Thank-you page (/merci): the order summary, kept for this tab only ─────

export interface OrderSummary {
  storeSlug: string
  lines: Array<{ name: string; variant: string; quantity: number; total: number; image: string | null; /** variant lists the articles of a pack */ pack?: boolean }>
  subtotal: number | null; shippingFee: number | null; total: number | null
  /** promo code applied to the order and its discount (absent / null = none) */
  couponCode?: string | null; discount?: number | null
  /** the buyer's city, as sent */
  city: string
  at: number
}
export const summaryKey = (slug: string) => `sellio-order-summary:${slug}`
/** A summary older than this is not shown (a later visit of /merci is a plain thank-you). */
export const SUMMARY_MAX_AGE_MS = 2 * 60 * 60 * 1000

const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null)

/** What sessionStorage holds → a summary of THIS store, recent, well-formed; anything else → null. */
export function parseSummary(raw: string | null | undefined, slug: string, now = Date.now()): OrderSummary | null {
  if (!raw) return null
  let o: Record<string, unknown>
  try { o = JSON.parse(raw) } catch { return null }
  if (!o || typeof o !== 'object' || o.storeSlug !== slug) return null
  const at = num(o.at)
  if (at === null || now - at > SUMMARY_MAX_AGE_MS || at - now > 60_000) return null
  if (!Array.isArray(o.lines)) return null
  const lines = o.lines.slice(0, 20).flatMap((x) => {
    const l = x && typeof x === 'object' ? (x as Record<string, unknown>) : {}
    const quantity = num(l.quantity), total = num(l.total)
    if (typeof l.name !== 'string' || quantity === null || total === null) return []
    return [{ name: l.name.slice(0, 120), variant: typeof l.variant === 'string' ? l.variant.slice(0, 600) : '', ...(l.pack === true && { pack: true }), quantity, total,
      image: typeof l.image === 'string' && /^https:\/\//.test(l.image) ? l.image : null }]
  })
  return {
    storeSlug: slug, lines, subtotal: num(o.subtotal), shippingFee: num(o.shippingFee), total: num(o.total),
    city: typeof o.city === 'string' ? o.city.slice(0, 60) : '', at,
    ...(typeof o.couponCode === 'string' && /^[A-Z0-9_-]{3,30}$/.test(o.couponCode) && num(o.discount) !== null
      ? { couponCode: o.couponCode, discount: num(o.discount) } : {}),
  }
}
