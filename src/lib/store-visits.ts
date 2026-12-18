// Anonymous visit counting of the public Sellio store (<slug>.sellioagency.store only).
// The page sends one tiny beacon per page shown; the API (sellio/apps/api/src/modules/store-visits) hashes
// IP + user agent + store with a salt that changes every day and never stores the IP. No cookie, nothing kept
// on the buyer's device. The merchant's own device can opt out with ?sellio_owner=1 (« Voir ma boutique »).
// Counts are INDICATIVE (public endpoint): never billing or credits.
// No imports: tested with `node --test` (tests/store-visits.test.mjs).

export type VisitKind = 'home' | 'product' | 'other'
export interface VisitBody { kind: VisitKind; productSlug?: string; fromAd: boolean }

export const OWNER_PARAM = 'sellio_owner'
export const OWNER_FLAG_KEY = 'sellio_owner'

/** Count only buyers' pages: the store's own address, never the dashboard host, never the merchant's preview. */
export const shouldCountVisits = (o: { preview: boolean; onStoreHost: boolean }): boolean => !o.preview && o.onStoreHost

/** Page path on the store host ("" base) → what kind of page it is. */
export function visitOf(pathname: string): { kind: VisitKind; productSlug?: string } {
  const p = String(pathname ?? '').replace(/\/+$/, '') || '/'
  if (p === '/') return { kind: 'home' }
  const m = /^\/products\/([^/]+)$/.exec(p)
  if (m) {
    let slug = m[1]!
    try { slug = decodeURIComponent(slug) } catch { /* keep raw */ }
    return { kind: 'product', productSlug: slug.toLowerCase().slice(0, 60) }
  }
  return { kind: 'other' }
}

/** Landed from an ad / tracked link (Meta, Google, TikTok, UTM). The click id itself is never sent. */
export function fromAd(search: string): boolean {
  try {
    const q = new URLSearchParams(search)
    return ['fbclid', 'gclid', 'ttclid', 'utm_source'].some((k) => !!q.get(k))
  } catch { return false }
}

/** « Voir ma boutique » link: the store marks this device as the merchant's and counts nothing on it. */
export function ownerUrl(url: string): string {
  try {
    const u = new URL(url)
    u.searchParams.set(OWNER_PARAM, '1')
    return u.toString()
  } catch { return url }
}

type StorageLike = { getItem(k: string): string | null; setItem(k: string, v: string): void }

/**
 * Reads ?sellio_owner=1 once: stores the flag on this device (localStorage of the store's own host) and gives the
 * URL without the parameter (to replace in the address bar). true = merchant's device → no beacon.
 */
export function ownerDevice(href: string, storage: StorageLike | null): { owner: boolean; cleanHref: string | null } {
  let cleanHref: string | null = null
  try {
    const u = new URL(href)
    if (u.searchParams.get(OWNER_PARAM) === '1') {
      try { storage?.setItem(OWNER_FLAG_KEY, '1') } catch { /* private mode: still skip this page */ }
      u.searchParams.delete(OWNER_PARAM)
      cleanHref = u.toString()
      return { owner: true, cleanHref }
    }
  } catch { /* bad URL */ }
  let owner = false
  try { owner = storage?.getItem(OWNER_FLAG_KEY) === '1' } catch { owner = false }
  return { owner, cleanHref }
}

/** One beacon, never awaited, never throws. Same origin: /storefront-api → the API's /s/<slug>/visit. */
export function sendVisit(slug: string, body: VisitBody, fetchImpl: typeof fetch | undefined = globalThis.fetch): void {
  if (!fetchImpl) return
  try {
    void fetchImpl(`/storefront-api/${encodeURIComponent(slug)}/visit`, {
      method: 'POST', keepalive: true, credentials: 'omit',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }).catch(() => {})
  } catch { /* never break the page */ }
}

/** The line under every counted store page, in the buyer's store language (StoreShell: fr / en / ar). */
export const VISIT_PRIVACY_TEXT: Record<'fr' | 'en' | 'ar' | 'es', string> = {
  fr: 'Les visites de cette boutique sont comptées de façon anonyme, sans cookie.',
  en: 'Visits to this store are counted anonymously, without cookies.',
  ar: 'تُحتسب زيارات هذا المتجر بشكل مجهول، دون ملفات تعريف الارتباط (كوكيز).',
  es: 'Las visitas a esta tienda se cuentan de forma anónima, sin cookies.',
}
export const visitPrivacyText = (lang: string): string =>
  VISIT_PRIVACY_TEXT[(lang as keyof typeof VISIT_PRIVACY_TEXT)] ?? VISIT_PRIVACY_TEXT.fr
