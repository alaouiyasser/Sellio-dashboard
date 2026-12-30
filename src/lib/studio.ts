// Rules of the store editor (components/store/studio, Dec 2026): what a text written ON the store changes, the product
// being made shown as the store will show it, and the « Qualité de la boutique » checklist. The editor draws the real
// store (components/storefront) from these. No runtime import: tested with `node --test` (tests/studio.test.mjs).
import type { Category, OptionDef, Product, Store, StoreInput } from './store-api'
import type { PublicProduct } from './storefront'

// ─── Texts written on the store ──────────────────────────────────────────────

/** The longest text of each editable key (characters). */
export const EDIT_LIMITS = { name: 60, title: 80, text: 160, cta: 40, announcement: 120, category: 60 } as const

const oneLine = (v: string) => v.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ')
const obj = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {})

/**
 * A text written on the store → the store as it now looks (`store`), what to save (`input`, PATCH /store) or the category to
 * rename. Keys: store.name, hero.title / hero.text / hero.cta, announcement.text, category:<id>, banner:<i>:title|text|cta.
 * The text is kept as typed (spaces tidied only when saved, by the API): `input` is null when there is nothing valid to
 * save yet (a store name of 1 letter).
 */
export function applyText(store: Store, categories: Category[], key: string, raw: string): {
  store: Store; categories: Category[]; input: StoreInput | null; category: { id: string; name: string } | null
} {
  const value = oneLine(raw)
  const none = { store, categories, input: null, category: null }
  if (key === 'store.name') {
    const name = value.slice(0, EDIT_LIMITS.name)
    return { ...none, store: { ...store, name }, input: name.trim().length >= 2 ? { name: name.trim() } : null }
  }
  const hero = /^hero\.(title|text|cta)$/.exec(key)
  if (hero) {
    const k = hero[1] as 'title' | 'text' | 'cta'
    const text = value.slice(0, EDIT_LIMITS[k])
    const next = { ...obj(store.hero), [k]: text }
    return { ...none, store: { ...store, hero: next }, input: { hero: { [k]: text.trim() } as StoreInput['hero'] } }
  }
  if (key === 'announcement.text') {
    const a = obj(store.announcement)
    const text = value.slice(0, EDIT_LIMITS.announcement)
    const link = typeof a.link === 'string' && a.link ? a.link : null
    // An empty text turns the bar off (the API refuses an empty bar that is on).
    const next = { enabled: text.trim().length > 0, text, link }
    return { ...none, store: { ...store, announcement: next }, input: { announcement: { enabled: next.enabled, text: text.trim(), link } } }
  }
  const cat = /^category:(.+)$/.exec(key)
  if (cat) {
    const id = cat[1]!
    if (!categories.some((c) => c.id === id)) return none
    const name = value.slice(0, EDIT_LIMITS.category)
    return { ...none, categories: categories.map((c) => (c.id === id ? { ...c, name } : c)), category: name.trim() ? { id, name: name.trim() } : null }
  }
  const banner = /^banner:(\d+):(title|text|cta)$/.exec(key)
  if (banner && Array.isArray(store.banners)) {
    const i = Number(banner[1]), k = banner[2] as 'title' | 'text' | 'cta'
    const list = store.banners as Array<Record<string, unknown>>
    if (!list[i]) return none
    const max = k === 'title' ? 80 : k === 'text' ? 120 : 30
    const banners = list.map((b, j) => (j === i ? { ...b, [k]: value.slice(0, max) } : b))
    const clean = banners.map((b) => ({ image_url: String(b.image_url ?? ''), title: String(b.title ?? '').trim(), text: String(b.text ?? '').trim(), cta: String(b.cta ?? '').trim(), target: String(b.target ?? 'catalog') }))
    return { ...none, store: { ...store, banners }, input: { banners: clean } }
  }
  return none
}

/** Several saves waiting (one pause): merged into one PATCH; nested hero / announcement fields merged too. */
export function mergeInput(a: StoreInput | null, b: StoreInput | null): StoreInput | null {
  if (!a) return b
  if (!b) return a
  const out: StoreInput = { ...a, ...b }
  if (a.hero && b.hero) out.hero = { ...a.hero, ...b.hero }
  return out
}

/** Turning a home section on or off (« Masquer », « + Ajouter une section »): the store's sections, the rest kept. */
export function withSection(store: Store, id: string, on: boolean): { store: Store; input: StoreInput } {
  const sections = { ...(store.sections ?? {}), [id]: on }
  return { store: { ...store, sections }, input: { sections } }
}

// ─── Undo / redo ─────────────────────────────────────────────────────────────

/** What « Annuler » brings back: the store and its category names. */
export interface Snapshot { store: Store; categories: Category[] }
export interface History { past: Snapshot[]; future: Snapshot[] }
export const HISTORY_MAX = 50
export const emptyHistory = (): History => ({ past: [], future: [] })
/** Before a change: the state it changes from (a new change clears « Rétablir »). */
export const pushHistory = (h: History, before: Snapshot): History => ({ past: [...h.past, before].slice(-HISTORY_MAX), future: [] })
export function undo(h: History, now: Snapshot): { history: History; state: Snapshot } | null {
  const prev = h.past[h.past.length - 1]
  return prev ? { history: { past: h.past.slice(0, -1), future: [now, ...h.future] }, state: prev } : null
}
export function redo(h: History, now: Snapshot): { history: History; state: Snapshot } | null {
  const next = h.future[0]
  return next ? { history: { past: [...h.past, now], future: h.future.slice(1) }, state: next } : null
}

/** Going back to a snapshot: what to save so the store matches it (store fields that differ, renamed categories). */
export function restoreInput(from: Snapshot, to: Snapshot): { input: StoreInput | null; categories: Array<{ id: string; name: string }> } {
  const input: StoreInput = {}
  const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null)
  const s = to.store
  if (!same(from.store.name, s.name) && s.name.trim().length >= 2) input.name = s.name.trim()
  if (!same(from.store.hero, s.hero)) {
    const h = obj(s.hero)
    input.hero = { ...(h as StoreInput['hero']), title: String(h.title ?? '').trim(), text: String(h.text ?? '').trim(), cta: String(h.cta ?? '').trim() } as StoreInput['hero']
  }
  if (!same(from.store.announcement, s.announcement)) {
    const a = obj(s.announcement)
    const text = String(a.text ?? '').trim()
    input.announcement = { enabled: a.enabled === true && !!text, text, link: typeof a.link === 'string' && a.link ? a.link : null }
  }
  if (!same(from.store.sections, s.sections)) input.sections = { ...(s.sections ?? {}) }
  if (!same(from.store.banners, s.banners) && Array.isArray(s.banners)) input.banners = s.banners as StoreInput['banners']
  if (!same(from.store.theme, s.theme) && s.theme) input.theme = s.theme
  if (!same(from.store.colors, s.colors) && s.colors) input.colors = s.colors
  if (!same(from.store.font, s.font)) input.font = s.font
  const categories = to.categories.filter((c) => {
    const before = from.categories.find((x) => x.id === c.id)
    return before && before.name !== c.name && c.name.trim()
  }).map((c) => ({ id: c.id, name: c.name.trim() }))
  return { input: Object.keys(input).length ? input : null, categories }
}

// ─── The product being made, as the store shows it ───────────────────────────

/** What the product form holds right now (components/store/ProductEditor.tsx, onDraft). */
export interface ProductDraft {
  id: string | null; name: string; price: string; compareAt: string; images: string[]; options: OptionDef[]
  description: string; categoryId: string
  /** The lines ticked « Vendu » with their price and stock (one line without options). */
  lines: Array<{ options: Record<string, string>; price: string; stock: string }>
  offers: Array<{ qty: string; price: string }>
}

const num = (s: string) => Number(String(s ?? '').replace(',', '.').trim())

/** The draft → the product the store page draws. A line with stock 0 shows as sold out, as on the store. */
export function draftToPublic(d: ProductDraft, slug = 'nouveau-produit'): PublicProduct {
  const price = num(d.price) > 0 ? num(d.price) : 0
  const compare = num(d.compareAt) > price ? num(d.compareAt) : null
  const defs = d.options.filter((o) => o.values.length > 0)
  return {
    id: d.id ?? 'brouillon', category_id: d.categoryId || null, name: d.name, slug, description: d.description.trim() || null, images: d.images,
    option_defs: defs, price, compare_at_price: compare, reference: null, details: null,
    bundle_offers: d.offers.map((o) => ({ qty: num(o.qty), price: num(o.price) })).filter((o) => Number.isInteger(o.qty) && o.qty >= 2 && o.price > 0),
    countdown_ends_at: null, position: 0, fitments: [], pack: null,
    variants: d.lines.map((l, i) => ({ id: `ligne-${i}`, options: l.options, price: num(l.price) > 0 ? num(l.price) : price, imageUrl: null, inStock: num(l.stock || '0') > 0, position: i })),
  }
}

/** A saved product (the dashboard's list) → the store's card / page. Packs show as a card (their page is edited elsewhere). */
export function productToPublic(p: Product, all: Product[]): PublicProduct {
  const lines = p.store_variants ?? p.variants ?? []
  const pack = p.pack ? { available: true, separate: null, count: p.pack.items.length } : null
  const packPhotos = p.pack && !p.images?.length ? [...new Set(p.pack.items.flatMap((i) => all.find((x) => x.id === i.product_id)?.images?.[0] ?? []))] : null
  return {
    id: p.id, category_id: p.category_id, name: p.name, slug: p.slug, description: p.description, images: packPhotos ?? p.images ?? [],
    option_defs: p.option_defs ?? [], price: Number(p.price), compare_at_price: p.compare_at_price, reference: p.reference, details: null,
    bundle_offers: p.bundle_offers ?? null, countdown_ends_at: p.countdown_ends_at ?? null, position: p.position, fitments: [],
    description_doc: p.description_doc ?? null, created_at: p.created_at ?? null, pack,
    variants: lines.map((v, i) => ({ id: v.id ?? `${p.id}-${i}`, options: v.options ?? {}, price: Number(v.price), imageUrl: v.image_url ?? null, inStock: pack ? true : Number(v.stock) > 0, position: i })),
  }
}

// ─── « Qualité de la boutique » ──────────────────────────────────────────────

export interface QualityItem {
  key: string
  /** French (tx() in the dashboard); {0} = the count. */
  text: string; count?: number
  done: boolean; weight: number
  /** What the editor opens to fix it. */
  fix: 'logo' | 'hero' | 'products' | 'photos' | 'descriptions' | 'categories' | 'infos' | 'stock'
}

/** The store's checklist and its score (0-100): only what a buyer really sees. */
export function storeQuality(store: Store, products: Product[], categories: Category[]): { score: number; items: QualityItem[] } {
  const live = products.filter((p) => p.status === 'active' && !p.pack)
  const fewPhotos = live.filter((p) => (p.images?.length ?? 0) < 3).length
  const noText = live.filter((p) => !p.description?.trim() && !p.description_doc).length
  const soldOut = live.filter((p) => { const v = p.store_variants ?? p.variants ?? []; return v.length > 0 && v.every((x) => Number(x.stock) <= 0) }).length
  const hero = obj(store.hero)
  const boutique = store.site_type !== 'landing'
  const items: QualityItem[] = [
    { key: 'products', text: 'Ajoutez au moins 4 produits', done: live.length >= 4, weight: 3, fix: 'products' },
    { key: 'logo', text: 'Ajoutez un logo', done: !!store.logo_url, weight: 2, fix: 'logo' },
    { key: 'hero', text: 'Ajoutez une photo de bannière', done: !!hero.image_url || (Array.isArray(store.banners) && store.banners.length > 0), weight: 2, fix: 'hero' },
    { key: 'photos', text: '{0} produit(s) avec moins de 3 photos', count: fewPhotos, done: live.length > 0 && fewPhotos === 0, weight: 2, fix: 'photos' },
    { key: 'descriptions', text: '{0} produit(s) sans description', count: noText, done: live.length > 0 && noText === 0, weight: 2, fix: 'descriptions' },
    { key: 'stock', text: '{0} produit(s) en rupture de stock', count: soldOut, done: soldOut === 0, weight: 1, fix: 'stock' },
    ...(boutique ? [{ key: 'categories', text: 'Rangez vos produits dans au moins 2 catégories', done: categories.length >= 2, weight: 1, fix: 'categories' as const }] : []),
    { key: 'infos', text: 'Ajoutez votre WhatsApp, votre ville et votre texte de livraison', done: !!store.whatsapp && !!store.city && !!store.delivery_text?.trim(), weight: 1, fix: 'infos' },
  ]
  const total = items.reduce((n, x) => n + x.weight, 0)
  const got = items.reduce((n, x) => n + (x.done ? x.weight : 0), 0)
  return { score: Math.round((got / total) * 100), items }
}

/** The product page's checklist while it is made (beside the page in the editor). */
export function productChecklist(d: ProductDraft): Array<{ key: string; text: string; done: boolean }> {
  const draft = draftToPublic(d)
  return [
    { key: 'name', text: 'Nom', done: d.name.trim().length >= 2 },
    { key: 'price', text: 'Prix', done: draft.price > 0 },
    { key: 'photos', text: '3 photos ou plus', done: d.images.length >= 3 },
    { key: 'description', text: 'Description', done: d.description.trim().length > 0 },
    { key: 'category', text: 'Catégorie', done: !!d.categoryId },
    { key: 'stock', text: 'Stock', done: draft.variants.some((v) => v.inStock) },
  ]
}
