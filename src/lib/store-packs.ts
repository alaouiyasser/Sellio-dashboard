// Packs of a Sellio store (API: modules/store-builder/packs.ts, docs/sql/2026-12-29-store-packs.sql): several products
// of the store sold as one, one price, one order. Pure rules shared by the pack page, the cart and the merchant's
// editor. No runtime import: tested with `node --test` (tests/store-packs.test.mjs).
import type { OptionDef } from './store-api'
import type { PublicSizeGuide, PublicVariant } from './storefront'

/** The merchant puts as many articles as he wants (founder, 29 Dec 2026). max: the API's guard against a broken request. */
export const PACK_LIMITS = { max: 200, label: 40 } as const

// ─── Pack page (GET /s/<slug>/products/<pack>) ───────────────────────────────

/** One article of a pack: ONE piece, with only the values the merchant kept, and its own size guide. */
export interface PackArticle {
  key: string; id: string
  /** the name the merchant gave it in this pack (« Haut »); null = the product's name */
  label: string | null
  name: string; slug: string; images: string[]; price: number
  option_defs: OptionDef[]; size_guide: PublicSizeGuide | null; variants: PublicVariant[]
}
export interface PublicPack {
  /** every article can be delivered now */
  available: boolean
  /** what the articles cost bought one by one, at their lowest prices; null when one is missing */
  separate: number | null
  count: number
  /** absent on the lists (cards only need the price and the photos) */
  items?: PackArticle[]
}

/** What the buyer chose: { article key: { option: value } }. */
export type PackPicks = Record<string, Record<string, string>>

export const articleOptions = (a: Pick<PackArticle, 'option_defs'>): OptionDef[] => (a.option_defs ?? []).filter((d) => d.values.length > 0)

/** The name of each article on the page; the same product twice becomes « T-shirt 1 » and « T-shirt 2 ». */
export function articleNames(items: Array<Pick<PackArticle, 'label' | 'name'>>): string[] {
  const names = items.map((a) => a.label?.trim() || a.name)
  const seen = new Map<string, number>()
  return names.map((n) => {
    if (names.filter((x) => x === n).length < 2) return n
    const k = (seen.get(n) ?? 0) + 1
    seen.set(n, k)
    return `${n} ${k}`
  })
}

/**
 * What is chosen when the page opens: the only value of an option, and the look (colour…) of the first variant in
 * stock. Never a size: a wrong size nobody noticed is a returned parcel.
 */
export function firstPicks(items: PackArticle[], isSize: (option: string) => boolean): PackPicks {
  return Object.fromEntries(items.map((a) => {
    const first = a.variants.find((v) => v.inStock) ?? a.variants[0]
    return [a.key, Object.fromEntries(articleOptions(a).flatMap((d) => {
      const v = d.values.length === 1 ? d.values[0] : isSize(d.name) ? '' : first?.options?.[d.name] ?? ''
      return v ? [[d.name, v]] : []
    }))]
  }))
}

export type ArticleState = 'missing' | 'unavailable' | 'soldOut' | 'ready'
/** The variant chosen for an article and what is left to do. */
export function articleChoice(a: PackArticle, chosen: Record<string, string> | undefined): { variant: PublicVariant | null; missing: string[]; state: ArticleState } {
  const defs = articleOptions(a), c = chosen ?? {}
  const missing = defs.filter((d) => !c[d.name]).map((d) => d.name)
  if (missing.length) return { variant: null, missing, state: 'missing' }
  const variant = (defs.length ? a.variants.find((v) => defs.every((d) => v.options?.[d.name] === c[d.name])) : a.variants[0]) ?? null
  return { variant, missing, state: !variant ? 'unavailable' : variant.inStock ? 'ready' : 'soldOut' }
}

const variantText = (a: PackArticle, v: PublicVariant) => {
  const o = v.options ?? {}
  const ordered = articleOptions(a).map((d) => o[d.name]).filter(Boolean)
  return (ordered.length ? ordered : Object.values(o).filter(Boolean)).join(' / ')
}

/** The whole pack: ready to order only when every article is. `choices` is what the order sends (article → variant). */
export function packChoice(items: PackArticle[], picks: PackPicks): {
  ready: boolean; choices: Record<string, string>; contents: string
  articles: Array<{ article: PackArticle; name: string } & ReturnType<typeof articleChoice>>
} {
  const names = articleNames(items)
  const articles = items.map((article, i) => ({ article, name: names[i], ...articleChoice(article, picks[article.key]) }))
  return {
    articles,
    ready: articles.length > 0 && articles.every((x) => x.state === 'ready'),
    choices: Object.fromEntries(articles.flatMap((x) => (x.variant ? [[x.article.key, x.variant.id]] : []))),
    contents: articles.map((x) => [x.name, x.variant ? variantText(x.article, x.variant) : ''].filter(Boolean).join(' ')).join(' + '),
  }
}

/** Key of a pack in the cart: the same pack with other sizes is another line. */
export const packLineKey = (packId: string, choices: Record<string, string>) =>
  `pack:${packId}:${Object.entries(choices).map(([k, v]) => `${k}=${v}`).sort().join(',')}`

// ─── Merchant's side ─────────────────────────────────────────────────────────

/**
 * The size guide of an article, without the sizes this pack does not offer (every row when none matches: a guide
 * written another way, « 38 / M »).
 */
export function guideForSizes(guide: PublicSizeGuide, sizes: string[]): PublicSizeGuide {
  const k = new Set(sizes.map((x) => x.trim().toLowerCase()))
  const rows = guide.rows.filter((r) => k.has(r.size.trim().toLowerCase()))
  return rows.length ? { ...guide, rows } : guide
}

/** The merchant's measurements of one size (« Poitrine : 102 cm »), shown under the sizes. A plain number is in cm. */
export function sizeMeasures(guide: PublicSizeGuide, size: string | undefined): Array<{ label: string; value: string }> {
  const k = (size ?? '').trim().toLowerCase()
  const row = k ? guide.rows.find((r) => r.size.trim().toLowerCase() === k) : undefined
  if (!row) return []
  return guide.columns.flatMap((c) => {
    const v = String(row.values?.[c.key] ?? '').trim()
    return v && v !== '-' && v !== '–' ? [{ label: c.label, value: /^[\d.,\s–-]+$/.test(v) ? `${v} cm` : v }] : []
  })
}

/** « T-shirt M + Jean 40 » → one article per line (cart, thank-you page). */
export const packContents = (contents: string): string => contents.split(' + ').join('\n')

/** store_products.pack as the API returns it to the merchant. */
export interface StoredPack { v: 1; items: Array<{ key: string; product_id: string; label: string | null; allow: Record<string, string[]> | null }> }
export interface PackProduct {
  id: string; name: string; images: string[]; price: number; status: string; option_defs?: OptionDef[] | null; pack?: StoredPack | null
  store_variants?: Array<{ options: Record<string, string>; price: number; stock: number }>
}

/** Same rule as the API (variantAllowed): an option without a restriction takes every value. */
export const variantKept = (allow: Record<string, string[]> | null | undefined, options: Record<string, string> | null | undefined): boolean =>
  !allow || Object.entries(allow).every(([name, values]) => options?.[name] === undefined || values.includes(options[name]))

/** The variants of a product that this article of the pack can be. */
export const keptVariants = (p: PackProduct | undefined, allow: Record<string, string[]> | null | undefined) =>
  (p?.store_variants ?? []).filter((v) => variantKept(allow, v.options))

/** Why a product cannot be in a pack today, or null. */
export function packProblem(p: PackProduct | undefined, allow?: Record<string, string[]> | null): 'missing' | 'hidden' | 'empty' | 'soldOut' | null {
  if (!p) return 'missing'
  if (p.status !== 'active') return 'hidden'
  const vs = keptVariants(p, allow)
  if (!vs.length) return 'empty'
  return vs.some((v) => Number(v.stock) > 0) ? null : 'soldOut'
}

const round2 = (n: number) => Math.round(n * 100) / 100
/** What the articles cost one by one, each at its lowest price: the « au lieu de » of the page. null = one is missing. */
export function separatePrice(items: Array<{ product_id: string; allow: Record<string, string[]> | null }>, products: PackProduct[]): number | null {
  let sum = 0
  for (const it of items) {
    const prices = keptVariants(products.find((p) => p.id === it.product_id), it.allow).map((v) => Number(v.price) || 0)
    if (!prices.length) return null
    sum += Math.min(...prices)
  }
  return items.length ? round2(sum) : null
}

/** What the buyer saves: null when the pack is not cheaper. */
export function packSaving(price: number, separate: number | null): { amount: number; percent: number } | null {
  if (separate === null || !(price > 0) || !(separate > price)) return null
  return { amount: round2(separate - price), percent: Math.round(((separate - price) / separate) * 100) }
}

/** The merchant's packs with what the store shows: the articles' photos when they have none, and the real « au lieu de ». */
export function withPackView<T extends PackProduct & { compare_at_price: number | null }>(products: T[]): T[] {
  if (!products.some((p) => p.pack)) return products
  return products.map((p) => {
    if (!p.pack) return p
    const separate = separatePrice(p.pack.items, products)
    const photos = [...new Set(p.pack.items.flatMap((i) => products.find((x) => x.id === i.product_id)?.images?.[0] ?? []))]
    return { ...p, images: p.images?.length ? p.images : photos, compare_at_price: packSaving(Number(p.price), separate) ? separate : null }
  })
}

/** The packs a product is in. */
export const packsWith = <T extends PackProduct>(productId: string, products: T[]): T[] => products.filter((p) => p.pack?.items.some((i) => i.product_id === productId))

// ─── Orders (dashboard) ──────────────────────────────────────────────────────

/**
 * Items shown one after the other, the articles of a same pack together: `pack` is its key (null = sold alone).
 * The order of the items never changes; `index` is the item's place in the order (photos, ticks).
 */
export function groupByPack<T>(items: T[], keyOf: (item: T) => string | null | undefined): Array<{ pack: string | null; items: Array<{ item: T; index: number }> }> {
  const out: Array<{ pack: string | null; items: Array<{ item: T; index: number }> }> = []
  items.forEach((item, index) => {
    const pack = keyOf(item) || null, last = out[out.length - 1]
    if (pack && last?.pack === pack) last.items.push({ item, index })
    else out.push({ pack, items: [{ item, index }] })
  })
  return out
}

/** The pack an order item belongs to: { name, ref } (same ref = same pack of the order), or null. */
export function itemPack(item: unknown): { name: string; ref: string; quantity: number; price: number } | null {
  const p = (item as { pack?: Record<string, unknown> } | null)?.pack
  if (!p || typeof p !== 'object' || typeof p.name !== 'string' || typeof p.ref !== 'string') return null
  return { name: p.name, ref: p.ref, quantity: Number(p.quantity) || 1, price: Number(p.price) || 0 }
}
