// Home banners (stores.banners): the slides at the top of a boutique home, the merchant's own photos with a title,
// a line and a button. They take the place of the single hero photo when there is at least one. No runtime import:
// tested with `node --test` (tests/store-banners.test.mjs).

export const BANNERS_MAX = 6
export const BANNER_LIMITS = { title: 60, text: 120, cta: 30 } as const
export interface Banner { image_url: string; title: string; text: string; cta: string; target: string }
/** Where the button goes: the catalogue, a category (its id) or a product (its slug). */
export type BannerTarget = { kind: 'catalog' } | { kind: 'category'; id: string } | { kind: 'product'; slug: string }

const TARGET_RE = /^(catalog|category:[0-9a-f-]{36}|product:[a-z0-9](?:[a-z0-9-]{0,118}[a-z0-9])?)$/i
const line = (v: unknown, max: number) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max)

/** Any value (older API, junk) → the valid slides only, as the API reads them (store-builder.ts bannersOf). */
export function bannersOf(v: unknown): Banner[] {
  if (!Array.isArray(v)) return []
  return v.flatMap((x): Banner[] => {
    if (!x || typeof x !== 'object' || Array.isArray(x)) return []
    const o = x as Record<string, unknown>
    if (typeof o.image_url !== 'string' || !/^https?:\/\//i.test(o.image_url)) return []
    const t = String(o.target ?? '').trim()
    return [{ image_url: o.image_url, title: line(o.title, BANNER_LIMITS.title), text: line(o.text, BANNER_LIMITS.text), cta: line(o.cta, BANNER_LIMITS.cta), target: TARGET_RE.test(t) ? t.toLowerCase() : 'catalog' }]
  }).slice(0, BANNERS_MAX)
}

export function parseTarget(t: string): BannerTarget {
  if (t.startsWith('category:')) return { kind: 'category', id: t.slice(9) }
  if (t.startsWith('product:')) return { kind: 'product', slug: t.slice(8) }
  return { kind: 'catalog' }
}
export const targetOf = (x: BannerTarget): string => (x.kind === 'category' ? `category:${x.id}` : x.kind === 'product' ? `product:${x.slug}` : 'catalog')

/**
 * The slide's link. A category or product that is not (or no longer) in the store goes to the catalogue, never to
 * an empty page. `categoryIds` / `productSlugs`: what the store shows now.
 */
export function bannerHref(base: string, b: Pick<Banner, 'target'>, categoryIds: ReadonlySet<string>, productSlugs: ReadonlySet<string>): string {
  const t = parseTarget(b.target)
  if (t.kind === 'category' && categoryIds.has(t.id)) return `${base || ''}/?c=${encodeURIComponent(t.id)}#catalogue`
  if (t.kind === 'product' && productSlugs.has(t.slug)) return `${base}/products/${t.slug}`
  return `${base || ''}/#catalogue`
}

/** Time a slide stays before the next one (ms); none move by themselves on « reduce motion » or with one slide. */
export const SLIDE_MS = 5000
