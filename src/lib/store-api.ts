// Store builder V1 (issue #69), PR 3a — merchant side of the Sellio store ("Ma boutique").
// Endpoints: /api/store/* (sellio/apps/api/src/routes/store-builder.routes.ts). Field names
// and allowed values mirror sellio/apps/api/src/modules/store-builder/store-builder.ts.
import { Baby, Car, Droplets, Headphones, House, Leaf, Package, ShoppingBag, Shirt, SprayCan, Target, Watch, type LucideIcon } from 'lucide-react'
import type { Motion } from './store-motion'
import type { DomainApi, DomainView } from './store-domain'
import { tx } from './i18n'
import { authFetch } from './api-fetch'
import { API_BASE } from './auth-client'
import { STORE_ROOT_DOMAIN } from './storefront-host'
import { ownerUrl } from './store-visits'
import type { DescriptionDoc } from './rich-description'
import type { StoredPack } from './store-packs'
import { IMAGE_INPUT_MAX_BYTES, isHeicBytes, isHeicName, isPhotoFile } from './image-file'
import type { GuideScope } from './size-guide'
import type { MerchantReview, MerchantReviewInput } from './store-reviews'
import type { AdjustMode, AdjustReason, Inventory, MovementsPage } from './stock'

// ─── Types (API rows) ────────────────────────────────────────────────────────

/** The 13 niches of step 1 (same list as STORE_PROFILES in sellio/apps/api/src/modules/store-builder/store-builder.ts). */
export type StoreProfile =
  | 'streetwear' | 'mode' | 'modeste' | 'parfums' | 'beaute' | 'beldi' | 'bijoux'
  | 'maison' | 'enfants' | 'gadgets' | 'auto' | 'mono' | 'autre'
export type SiteType = 'landing' | 'boutique' | 'both'
export type ThemeId = 'impact' | 'essentiel' | 'elegance' | 'conversion' | 'editorial' | 'vitrine' | 'naturel' | 'tech'
export type StoreStatus = 'draft' | 'pending' | 'online' | 'suspended'
export type ColorKey = 'primary' | 'secondary' | 'button' | 'background' | 'text'
export type Colors = Record<ColorKey, string>

export interface Store {
  id: string; slug: string; name: string; profile: StoreProfile | null; site_type: SiteType | null; theme: ThemeId | null
  colors: Partial<Colors> | null; font: string | null; logo_url: string | null; whatsapp: string | null; city: string | null
  delivery_text: string | null; return_text: string | null; sections: Record<string, boolean> | null
  status: StoreStatus; activated_at: string | null
  /** Boutique hero (stores.hero). Read through heroOf() (lib/store-hero.ts): absent on an older API. */
  hero?: unknown
  /** stores.announcement / stores.social (Lot A): read through announcementOf() / socialOf() (lib/store-extras.ts). */
  announcement?: unknown
  social?: unknown
  /** stores.image_display ({ shape, fill }): how product photos are framed. Read through imageDisplayOf() (lib/store-photos.ts). */
  image_display?: unknown
  /** stores.motion: how blocks appear while scrolling ('aucune' … 'elegante'). Read through motionOf() (lib/store-motion.ts). */
  motion?: unknown
  /** stores.banners: the home slides. Read through bannersOf() (lib/store-banners.ts): absent on an older API. */
  banners?: unknown
}
/** Body of POST/PATCH /store (camelCase, as the API reads it). */
export interface StoreInput {
  name?: string; slug?: string; profile?: StoreProfile; siteType?: SiteType; theme?: ThemeId; colors?: Partial<Colors>
  font?: string | null; logoUrl?: string | null; whatsapp?: string | null; city?: string | null
  deliveryText?: string | null; returnText?: string | null; sections?: Record<string, boolean>
  /** { mode, opacity 0-70, image_url (one of the merchant's uploads, or null = default) }: the API keeps the previous value of an invalid field. */
  hero?: { mode?: 'dark' | 'light'; opacity?: number; image_url?: string | null }
  /** text ≤ 120; link: https://… or a store page « /… »; null = removed */
  announcement?: { enabled: boolean; text: string; link: string | null } | null
  /** each: a profile URL or @name (the API turns it into the URL); '' = removed */
  social?: Partial<Record<'instagram' | 'tiktok' | 'facebook', string>>
  /** How product photos are framed (lib/store-photos.ts); a missing field keeps its value. */
  imageDisplay?: { shape?: 'auto' | 'square' | 'portrait' | 'original'; fill?: boolean }
  /** How blocks appear while scrolling (lib/store-motion.ts). */
  motion?: Motion
  /** The home slides (lib/store-banners.ts), at most 6; [] = none. */
  banners?: Array<{ image_url: string; title: string; text: string; cta: string; target: string }>
}

export interface Category { id: string; parent_id: string | null; name: string; image_url: string | null; position: number }
/**
 * One option of a product. swatches / images: optional per-value extras (merchant's exact colour,
 * product photos of that colour), kept by the API only for values of the option and photos of the product.
 */
export interface OptionDef { name: string; values: string[]; swatches?: Record<string, string>; images?: Record<string, string[]> }
export interface Variant { id?: string; options: Record<string, string>; price: number; stock: number; sku: string | null; image_url?: string | null }
export interface Fitment { id?: string; make: string; model: string; year_from: number | null; year_to: number | null }
export interface Product {
  id: string; category_id: string | null; name: string; slug: string; description: string | null; images: string[]
  option_defs: OptionDef[]; price: number; compare_at_price: number | null; reference: string | null
  status: 'draft' | 'active' | 'archived'; position: number; created_at?: string
  /** Own fee (custom) or surcharge (surcharge) of the product; null for the other modes. */
  shipping_fee?: number | null
  /** How the product counts in the order's ONE delivery fee. Absent (API before the SQL): a fee = surcharge. */
  shipping_mode?: ShippingMode
  /** The store's size guide shown on this product (null = none). */
  size_guide_id?: string | null
  /** Rich description (Lot C); null/absent = the plain description. */
  description_doc?: unknown
  /** Quantity offers: `price` is the total for `qty` pieces (lineTotal in lib/storefront.ts). */
  bundle_offers?: Array<{ qty: number; price: number }> | null
  /** End of the product's countdown (ISO); shown only while in the future. */
  countdown_ends_at?: string | null
  store_variants?: Variant[]; variants?: Variant[]; fitments?: Fitment[]
  /** This product is a pack (lib/store-packs.ts); null / absent = a normal product. */
  pack?: StoredPack | null
}
export interface ProductInput {
  name?: string; description?: string | null; images?: string[]; options?: OptionDef[]; price?: number
  compareAtPrice?: number | null; reference?: string | null; status?: 'draft' | 'active'; categoryId?: string | null
  /** The product's own fee (custom) or surcharge (surcharge); ignored for the other modes. */
  shippingFee?: number | null
  /** Delivery mode of the product (sent with shippingFee). */
  shippingMode?: ShippingMode
  /** Size guide of the store; null detaches it. */
  sizeGuideId?: string | null
  /** Rich description: the API also stores its plain text in description. null = plain text only. */
  descriptionDoc?: DescriptionDoc | null
  /** Up to 3 quantity offers (API LIMITS.bundleOffers); [] removes them. */
  bundleOffers?: Array<{ qty: number; price: number }>
  /** ISO end date of the countdown, in the future (the API refuses a past one); null removes it. */
  countdownEndsAt?: string | null
  /** The articles of a pack, in order. `key` keeps an article the same from one save to the next. Absent = a normal product. */
  pack?: { items: Array<{ key?: string; productId: string; label?: string | null; allow?: Record<string, string[]> | null }> }
}

/**
 * Size guide (GET/POST/PATCH /store/size-guides): rows = sizes, columns = measurements in cm (weight in kg).
 * A column keeps its key when renamed (row values point to it). Limits: SIZE_GUIDE_LIMITS of the API.
 */
/** kind: what the buyer can find his size with (lib/size-guide.ts). */
export interface SizeGuideColumn { key: string; label: string; kind?: 'weight' | 'height' | 'waist' | 'foot' | null }
export interface SizeGuideRow { size: string; values: Record<string, string> }
export interface SizeGuide {
  id: string; name: string; columns: SizeGuideColumn[]; rows: SizeGuideRow[]
  how_to_measure: string | null; image_url: string | null; position: number
  /** Guide of the whole store for a kind of article; null = guide of one product (lib/size-guide.ts). */
  applies_to?: GuideScope | null
}
export interface SizeGuideInput {
  appliesTo?: GuideScope | null
  name?: string; columns?: SizeGuideColumn[]; rows?: SizeGuideRow[]; howToMeasure?: string | null; imageUrl?: string | null
}
export const SIZE_GUIDE_MAX = { columns: 8, rows: 30, label: 30, size: 20, value: 12, howToMeasure: 600 } as const

/**
 * Delivery mode of a product (store_products.shipping_mode). The order pays ONE fee: the highest of what its products
 * still pay. store = the store's fee (or its city's); custom = its own fee; surcharge = store's fee + its fee (the rule
 * before 12 Dec 2026); free = « Livraison gratuite »; included = « Livraison incluse » (its price covers it).
 */
export type ShippingMode = 'store' | 'custom' | 'surcharge' | 'free' | 'included'
/** The mode a product is in, also for a product saved before the modes (a fee = surcharge). */
export function productShippingMode(p: Pick<Product, 'shipping_mode' | 'shipping_fee'> | null | undefined): ShippingMode {
  const hasFee = p?.shipping_fee !== null && p?.shipping_fee !== undefined
  const m = p?.shipping_mode
  if (m === 'free' || m === 'included' || m === 'store') return m
  if (m === 'custom' || m === 'surcharge') return hasFee ? m : 'store'
  return hasFee ? 'surcharge' : 'store'
}

/** GET/PUT /store/shipping: delivery fees of the store (default fee, free-delivery threshold, fee per city, free rules). */
export interface ShippingZone { cityKey: string; cityName: string; fee: number }
export interface ShippingSettings {
  shippingFee: number; freeShippingThreshold: number | null; zones: ShippingZone[]
  /** false = only the zones' cities may order. Absent (older API) = true. */
  acceptOtherCities?: boolean
  /** Free delivery from this many products (units) in the order; null = off. Absent = older API. */
  freeMinItems?: number | null
  /** A product priced at this or more ships free; null = off. Absent = older API. */
  freeMinProductPrice?: number | null
}
/** freeMinItems of the API: 2 to 100. */
export const FREE_MIN_ITEMS_MAX = 100

/** GET/POST /store/activation (activationInfo() of the API): Instagram follow + screenshot on WhatsApp, no payment. */
export interface Activation {
  /** Status of the Sellio store; null when the merchant has none (Démarrage with his own website). */
  status: StoreStatus | null; configured: boolean
  hasStore?: boolean
  /** false only for a Démarrage account the founder has not activated yet. */
  accountActivated?: boolean
  instagramHandle: string | null; instagramUrl: string | null
  supportWhatsapp: string | null; whatsappLink: string | null; message: string
  /** A delivery company is connected: required before asking for the activation (older API: undefined). */
  carrierConnected?: boolean
  request: { id: string; status: 'pending' | 'approved' | 'rejected'; reason: string | null; created_at: string; decided_at: string | null } | null
}

export interface VisitTotals { visits: number; pageViews: number; productViews: number; orders: number; conversionPct: number }
export interface StoreVisitStats {
  store: { online: boolean } | null
  today: VisitTotals; last7: VisitTotals; last30: VisitTotals
  series: { day: string; visits: number; pageViews: number; productViews: number; orders: number }[]
}

/** WhatsApp Business link for « je n'ai pas compris » on the delivery step (support number from the API). */
export const carrierHelpLink = (supportWhatsapp: string | null | undefined): string | null => {
  const n = String(supportWhatsapp ?? '').replace(/\D/g, '')
  return n ? `https://wa.me/${n}?text=${encodeURIComponent('Bonjour Sellio, je veux intégrer ma société de livraison.')}` : null
}

// ─── Calls ───────────────────────────────────────────────────────────────────

export class StoreApiError extends Error { constructor(public status: number, message: string) { super(message) } }

async function call<T = Record<string, unknown>>(path: string, init?: RequestInit): Promise<T> {
  const res = await authFetch(`${API_BASE}/api${path}`, {
    credentials: 'include', ...init,
    // Content-Type only with a JSON body: a bodiless POST/DELETE declared as JSON is answered 400 by the API.
    headers: init?.body == null || init.body instanceof FormData ? init?.headers : { 'Content-Type': 'application/json', ...init.headers },
  })
  const data = await res.json().catch(() => ({})) as { success?: boolean; error?: string | { message?: string } }
  if (res.status === 429) throw new StoreApiError(429, tx('Trop de demandes : réessayez dans une minute'))
  const err = typeof data?.error === 'string' ? data.error : data?.error?.message
  if (!res.ok || data?.success === false) throw new StoreApiError(res.status, err || tx('Erreur ({0})', [res.status]))
  return data as unknown as T
}
const json = (method: string, body: unknown): RequestInit => ({ method, body: JSON.stringify(body) })

export const storeApi = {
  get: () => call<{ store: Store | null }>('/store').then((d) => d.store),
  /** Visits of the online store (indicative): today / 7 / 30 days + 30-day series. */
  visits: () => call<{ visits: StoreVisitStats }>('/store/visits').then((d) => d.visits),
  create: (b: StoreInput) => call<{ store: Store }>('/store', json('POST', b)).then((d) => d.store),
  update: (b: StoreInput) => call<{ store: Store }>('/store', json('PATCH', b)).then((d) => d.store),
  /** Custom domain (lib/store-domain.ts): read, connect, « Vérifier », remove. */
  domain: {
    get: () => call<{ domain: DomainView }>('/store/domain').then((d) => d.domain),
    connect: (domain: string) => call<{ domain: DomainView }>('/store/domain', json('POST', { domain })).then((d) => d.domain),
    check: () => call<{ domain: DomainView }>('/store/domain/check', { method: 'POST' }).then((d) => d.domain),
    remove: () => call<{ domain: DomainView }>('/store/domain', { method: 'DELETE' }).then((d) => d.domain),
  } satisfies DomainApi,

  uploadImage: async (file: File): Promise<string> => {
    const blob = await compressImage(file)
    const fd = new FormData()
    fd.append('file', blob, 'image.' + (blob.type === 'image/png' ? 'png' : blob.type === 'image/webp' ? 'webp' : 'jpg'))
    return (await call<{ url: string }>('/store/images', { method: 'POST', body: fd })).url
  },

  categories: () => call<{ categories: Category[] }>('/store/categories').then((d) => d.categories),
  createCategory: (name: string, parentId: string | null = null) =>
    call<{ category: Category }>('/store/categories', json('POST', { name, parentId })).then((d) => d.category),
  /** name, parent, or photo (imageUrl: an image uploaded with uploadImage, or null to remove it). */
  updateCategory: (id: string, b: { name?: string; parentId?: string | null; imageUrl?: string | null }) =>
    call<{ category: Category }>(`/store/categories/${id}`, json('PATCH', b)).then((d) => d.category),
  deleteCategory: (id: string) => call(`/store/categories/${id}`, { method: 'DELETE' }),
  /** The category holds exactly these products, in this order; the API answers with the products that moved. */
  setCategoryProducts: (id: string, productIds: string[]) =>
    call<{ products: Array<{ id: string; category_id: string | null; position: number }> }>(`/store/categories/${id}/products`, json('PUT', { productIds })).then((d) => d.products),
  reorderCategories: (order: Array<{ id: string; parentId: string | null; position: number }>) =>
    call<{ categories: Category[] }>('/store/categories/order', json('PUT', { order })).then((d) => d.categories),

  products: () => call<{ products: Product[] }>('/store/products').then((d) => d.products),
  product: (id: string) => call<{ product: Product }>(`/store/products/${id}`).then((d) => d.product),
  createProduct: (b: ProductInput) => call<{ product: Product }>('/store/products', json('POST', b)).then((d) => d.product),
  updateProduct: (id: string, b: ProductInput) => call<{ product: Product }>(`/store/products/${id}`, json('PATCH', b)).then((d) => d.product),
  archiveProduct: (id: string) => call(`/store/products/${id}`, { method: 'DELETE' }),
  /**
   * stockBase: the stock shown when the page was loaded. The API then applies only the change typed
   * (stock − stockBase), so pieces taken by an order confirmed meanwhile are not given back. Omit it for a new line.
   */
  setVariants: (id: string, variants: Array<{ options: Record<string, string>; price: number; stock: number; stockBase?: number; sku?: string | null }>) =>
    call<{ variants: Variant[] }>(`/store/products/${id}/variants`, json('PUT', { variants })).then((d) => d.variants),
  setFitments: (id: string, fitments: Array<{ make: string; model: string; yearFrom: number | null; yearTo: number | null }>) =>
    call<{ fitments: Fitment[] }>(`/store/products/${id}/fitments`, json('PUT', { fitments })).then((d) => d.fitments),

  sizeGuides: () => call<{ sizeGuides: SizeGuide[] }>('/store/size-guides').then((d) => d.sizeGuides),
  createSizeGuide: (b: SizeGuideInput) => call<{ sizeGuide: SizeGuide }>('/store/size-guides', json('POST', b)).then((d) => d.sizeGuide),
  updateSizeGuide: (id: string, b: SizeGuideInput) => call<{ sizeGuide: SizeGuide }>(`/store/size-guides/${id}`, json('PATCH', b)).then((d) => d.sizeGuide),
  deleteSizeGuide: (id: string) => call(`/store/size-guides/${id}`, { method: 'DELETE' }),

  /** Draft description by AI (gpt-4o-mini) from the first photo, name, niche and options. Nothing is saved. */
  /** AI draft from the first photo. suggest (Dec 2026): the name may be empty, and a name and one of `categories` are proposed too. */
  describeProduct: (b: { imageUrl: string; name: string; niche: StoreProfile; options: OptionDef[]; lang: string; suggest?: boolean; categories?: Array<{ id: string; name: string }> }) =>
    call<{ description: string; name?: string; categoryId?: string | null }>('/store/products/describe', json('POST', b)),

  shipping: () => call<{ shipping: ShippingSettings }>('/store/shipping').then((d) => d.shipping),
  /** `zones` is the complete list; with zones, `shippingFee` must be sent too (0 accepted). */
  updateShipping: (b: { shippingFee?: number; freeShippingThreshold?: number | null; zones?: ShippingZone[]; acceptOtherCities?: boolean
    freeMinItems?: number | null; freeMinProductPrice?: number | null }) =>
    call<{ shipping: ShippingSettings }>('/store/shipping', json('PUT', b)).then((d) => d.shipping),

  activation: () => call<{ activation: Activation }>('/store/activation').then((d) => d.activation),
  requestActivation: () => call<{ activation: Activation }>('/store/activation', { method: 'POST' }).then((d) => d.activation),

  // Reviews (Lot C). available=false: the SQL of Lot C has not run yet.
  reviews: (q: { status?: string; productId?: string } = {}) => {
    const qs = new URLSearchParams(Object.entries(q).filter(([, v]) => v) as Array<[string, string]>).toString()
    return call<{ reviews: MerchantReview[]; available: boolean }>(`/store/reviews${qs ? `?${qs}` : ''}`)
  },
  pendingReviews: () => call<{ count: number }>('/store/reviews/pending-count').then((d) => d.count),
  createReview: (b: MerchantReviewInput) => call<{ review: MerchantReview }>('/store/reviews', json('POST', b)).then((d) => d.review),
  updateReview: (id: string, b: MerchantReviewInput) => call<{ review: MerchantReview }>(`/store/reviews/${id}`, json('PATCH', b)).then((d) => d.review),
  deleteReview: (id: string) => call(`/store/reviews/${id}`, { method: 'DELETE' }),
  reorderReviews: (productId: string, order: string[]) => call<{ reviews: MerchantReview[] }>('/store/reviews/order', json('PUT', { productId, order })),

  // Stock (sellio/apps/api/src/modules/store-builder/stock.service.ts). 404 = no store yet.
  stock: () => call<{ stock: Inventory }>('/store/stock').then((d) => d.stock),
  /** History, newest first, 50 per page; `before` = the `next` of the previous page. */
  stockMovements: (q: { variantId?: string; before?: number } = {}) => {
    const qs = new URLSearchParams()
    if (q.variantId) qs.set('variantId', q.variantId)
    if (q.before) qs.set('before', String(q.before))
    const s = qs.toString()
    return call<MovementsPage & { success?: boolean }>(`/store/stock/movements${s ? `?${s}` : ''}`)
  },
  adjustStock: (variantId: string, b: { mode: AdjustMode; quantity: number; reason: AdjustReason; note?: string | null }) =>
    call<{ variant: { variantId: string; stock: number; level: 'ok' | 'low' | 'out' } }>(`/store/stock/${variantId}/adjust`, json('POST', b)).then((d) => d.variant),
  /** null = no low-stock alert (only « Rupture »). */
  setStockThreshold: (lowStockThreshold: number | null) =>
    call<{ threshold: number | null }>('/store/stock/settings', json('PUT', { lowStockThreshold })).then((d) => d.threshold),
}

// ─── Images: compressed in the browser (the API refuses more than 1 MB) ──────

const IMAGE_MAX_SIDE = 1600
const IMAGE_MAX_BYTES = 1024 * 1024

function loadImage(src: Blob): Promise<HTMLImageElement> {
  const url = URL.createObjectURL(src)
  return new Promise<HTMLImageElement>((ok, ko) => {
    const i = new Image()
    i.onload = () => { ok(i); URL.revokeObjectURL(url) }
    i.onerror = () => { ko(new Error('undecodable')); URL.revokeObjectURL(url) }
    i.src = url
  })
}

/** HEIC (iPhone) for the browsers that cannot draw it: converted here, the converter is loaded only then. */
async function fromHeic(file: File): Promise<Blob> {
  const { heicTo } = await import('heic-to/next')
  return heicTo({ blob: file, type: 'image/jpeg', quality: 0.92 })
}

/**
 * Any picture the browser can read (JPEG, PNG, WebP, AVIF, GIF: its first frame, BMP, HEIC…) → WebP, or JPEG where
 * the browser cannot write WebP, at most 1600 px and 1 MB: what the API stores.
 */
export async function compressImage(file: File): Promise<Blob> {
  if (!isPhotoFile(file)) throw new Error(tx('Choisissez une photo (JPG, PNG, WebP, AVIF, HEIC…)'))
  if (file.size > IMAGE_INPUT_MAX_BYTES) throw new Error(tx('Photo trop lourde (30 Mo au maximum)'))
  let img: HTMLImageElement
  try {
    img = await loadImage(file)
  } catch {
    const heic = isHeicName(file) || isHeicBytes(new Uint8Array(await file.slice(0, 64).arrayBuffer()))
    if (!heic) throw new Error(tx('Ce navigateur ne peut pas ouvrir cette photo : enregistrez-la en JPG ou PNG, puis réessayez'))
    try { img = await loadImage(await fromHeic(file)) } catch { throw new Error(tx('Photo HEIC illisible : enregistrez-la en JPG, puis réessayez')) }
  }
  const scale = Math.min(1, IMAGE_MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(img.naturalWidth * scale))
  canvas.height = Math.max(1, Math.round(img.naturalHeight * scale))
  canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height)
  for (const q of [0.85, 0.75, 0.6, 0.45]) {
    const blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, 'image/webp', q))
    const out = blob && blob.type === 'image/webp' ? blob : await new Promise<Blob | null>((ok) => canvas.toBlob(ok, 'image/jpeg', q))
    if (out && out.size <= IMAGE_MAX_BYTES) return out
  }
  throw new Error(tx('Image trop lourde, choisissez-en une plus petite'))
}

// ─── Public links ────────────────────────────────────────────────────────────
// NEXT_PUBLIC_STORE_BASE_URL can override the public address of the stores: "https://{slug}.example.com"
// (sub-domain template) or "https://example.com" (→ /<slug>). Not set → https://<slug>.<STORE_ROOT_DOMAIN>,
// the wildcard domain that src/proxy.ts rewrites to /storefront/<slug>. Never the dashboard host + /s/<slug>:
// the dashboard has no /s route (that path is the API's), it answered 404.

const STORE_BASE = (process.env.NEXT_PUBLIC_STORE_BASE_URL ?? '').trim().replace(/\/+$/, '')
const origin = () => (typeof window !== 'undefined' ? window.location.origin : '')

/** Public store link for a base: {slug} template, plain base (→ /<slug>), or <slug>.<root domain>. */
export function storeUrlFor(base: string, slug: string, root: string = STORE_ROOT_DOMAIN): string {
  if (!base) return `https://${slug}.${root}`
  return base.includes('{slug}') ? base.replace('{slug}', slug) : `${base}/${slug}`
}
export const storeUrl = (slug: string) => storeUrlFor(STORE_BASE, slug)
/** « Voir ma boutique » for the merchant: same address + ?sellio_owner=1 (his device is then never counted as a visit). */
export const ownerStoreUrl = (slug: string) => ownerUrl(storeUrl(slug))
/** The owner's preview on the dashboard host (works while the store is draft/pending: it uses his session). */
export const storePreviewUrl = (slug: string) => `${origin()}/storefront/${slug}`
/** One link per product, for WhatsApp quick replies and ads. */
export const productUrl = (storeSlug: string, productSlug: string) => `${storeUrl(storeSlug)}/products/${productSlug}`
/** What is around the slug in the address, for the "Adresse de la boutique" field (no https://). */
export function storeUrlParts(): { before: string; after: string } {
  const marker = 'SLUGMARK'
  const [before = '', after = ''] = storeUrl(marker).replace(/^https?:\/\//, '').split(marker)
  return { before, after }
}

// ─── Presets (one per niche) ─────────────────────────────────────────────────
// A niche decides which sections, filters and product fields the merchant sees (and which are
// on at first); the merchant still turns each one on or off. Filters are stored as `filter_*`
// keys of store.sections.

export interface OptionPreset { name: string; values: string[] }
export interface ProfilePreset {
  id: StoreProfile; label: string; hint: string; /** Shown on the step-1 card while the niche photo is missing. */
  icon: LucideIcon; siteType: SiteType
  /** Card photo of step 1 (public/store-niches/<id>.webp); a coloured card if the file is missing. */
  photo: string; tint: string
  options: OptionPreset[]
  /** Sections this niche can show, and the ones on at first. */
  sections: string[]; defaultOff?: string[]
  filters: string[]
  /** Product fields: colour swatches on the colour chips, compatible vehicles. */
  fields: { colorSwatches: boolean; vehicles: boolean }
  /** Categories suggested at the categories step (ticked, renamable). */
  categories: string[]
}

/** The general sections every store can have (and the only ones of « Autre »). */
export const GENERAL_SECTIONS = ['hero', 'categories', 'featured', 'banners', 'trust', 'faq', 'footer']
const STORE = (...extra: string[]) => [...GENERAL_SECTIONS.slice(0, 3), ...extra, ...GENERAL_SECTIONS.slice(3), 'delivery', 'whatsapp_button']

const COLORS_CLOTHES = ['Noir', 'Blanc', 'Gris', 'Beige', 'Marron', 'Bleu', 'Rouge', 'Vert', 'Rose']
const SIZES = ['XS', 'S', 'M', 'L', 'XL', 'XXL']
const photo = (id: string) => `/store-niches/${id}.webp`

export const PROFILES: ProfilePreset[] = [
  {
    id: 'streetwear', label: 'Streetwear', hint: 'Hoodies, t-shirts, sneakers', icon: Shirt, siteType: 'boutique', photo: photo('streetwear'), tint: '#1f2937',
    options: [{ name: 'Taille', values: SIZES }, { name: 'Pointure', values: ['38', '39', '40', '41', '42', '43', '44', '45'] }, { name: 'Couleur', values: COLORS_CLOTHES }],
    sections: STORE('new_arrivals', 'size_guide'), filters: ['filter_size', 'filter_color', 'filter_price'],
    fields: { colorSwatches: true, vehicles: false }, categories: ['Hoodies', 'T-shirts', 'Pantalons', 'Sneakers', 'Accessoires'],
  },
  {
    id: 'mode', label: 'Mode', hint: 'Vêtements et chaussures, homme et femme', icon: ShoppingBag, siteType: 'boutique', photo: photo('mode'), tint: '#9d174d',
    options: [{ name: 'Taille', values: SIZES }, { name: 'Pointure', values: ['36', '37', '38', '39', '40', '41', '42', '43', '44', '45'] }, { name: 'Couleur', values: COLORS_CLOTHES }],
    sections: STORE('new_arrivals', 'size_guide'), filters: ['filter_size', 'filter_color', 'filter_gender', 'filter_price'],
    fields: { colorSwatches: true, vehicles: false }, categories: ['Femme', 'Homme', 'Chaussures', 'Sacs', 'Accessoires'],
  },
  {
    id: 'modeste', label: 'Mode modeste', hint: 'Abayas, djellabas, kaftans', icon: Shirt, siteType: 'boutique', photo: photo('modeste'), tint: '#6b4f3a',
    options: [{ name: 'Taille', values: ['S', 'M', 'L', 'XL', 'XXL', 'Taille unique'] }, { name: 'Longueur', values: ['52', '54', '56', '58', '60'] }, { name: 'Couleur', values: COLORS_CLOTHES }],
    sections: STORE('new_arrivals', 'size_guide'), filters: ['filter_size', 'filter_color', 'filter_price'],
    fields: { colorSwatches: true, vehicles: false }, categories: ['Abayas', 'Djellabas', 'Kaftans', 'Hijabs', 'Ensembles'],
  },
  {
    id: 'parfums', label: 'Parfums', hint: 'Contenances, homme / femme, décants', icon: SprayCan, siteType: 'boutique', photo: photo('parfums'), tint: '#7c3aed',
    options: [
      { name: 'Contenance', values: ['5 ml', '10 ml', '30 ml', '50 ml', '100 ml'] },
      { name: 'Type', values: ['Eau de parfum', 'Eau de toilette', 'Huile parfumée', 'Musc'] },
    ],
    sections: STORE('new_arrivals'), filters: ['filter_gender', 'filter_family', 'filter_price'],
    fields: { colorSwatches: false, vehicles: false }, categories: ['Homme', 'Femme', 'Décants', 'Coffrets'],
  },
  {
    id: 'beaute', label: 'Beauté et skincare', hint: 'Soins visage, corps, cheveux', icon: Droplets, siteType: 'boutique', photo: photo('beaute'), tint: '#db2777',
    options: [
      { name: 'Contenance', values: ['30 ml', '50 ml', '100 ml', '200 ml', '500 ml'] },
      { name: 'Type de peau', values: ['Tous types', 'Normale', 'Sèche', 'Grasse', 'Mixte', 'Sensible'] },
    ],
    sections: STORE('benefits', 'how_to_use'), filters: ['filter_price'],
    fields: { colorSwatches: false, vehicles: false }, categories: ['Visage', 'Corps', 'Cheveux', 'Maquillage', 'Coffrets'],
  },
  {
    id: 'beldi', label: 'Naturel et beldi', hint: 'Huiles, savon beldi, miel, amlou', icon: Leaf, siteType: 'boutique', photo: photo('beldi'), tint: '#4d7c0f',
    options: [{ name: 'Format', values: ['100 g', '250 g', '500 g', '1 kg', '100 ml', '250 ml', '500 ml', '1 L'] }],
    sections: STORE('benefits', 'how_to_use'), filters: ['filter_price'],
    fields: { colorSwatches: false, vehicles: false }, categories: ['Huiles', 'Savon et ghassoul', 'Miel et amlou', 'Épices', 'Plantes'],
  },
  {
    id: 'bijoux', label: 'Montres et bijoux', hint: 'Montres, bagues, colliers, bracelets', icon: Watch, siteType: 'boutique', photo: photo('bijoux'), tint: '#a16207',
    options: [{ name: 'Taille de bague', values: ['50', '52', '54', '56', '58', '60', '62'] }, { name: 'Finition', values: ['Doré', 'Argenté', 'Rosé', 'Noir'] }],
    sections: STORE('new_arrivals'), filters: ['filter_gender', 'filter_price'],
    fields: { colorSwatches: false, vehicles: false }, categories: ['Montres', 'Bracelets', 'Colliers', 'Bagues', 'Boucles d’oreilles'],
  },
  {
    id: 'maison', label: 'Maison et cuisine', hint: 'Cuisine, déco, rangement', icon: House, siteType: 'boutique', photo: photo('maison'), tint: '#0f766e',
    options: [{ name: 'Taille', values: ['Petit', 'Moyen', 'Grand'] }, { name: 'Couleur', values: ['Noir', 'Blanc', 'Gris', 'Beige', 'Bois', 'Doré'] }],
    sections: STORE('new_arrivals', 'benefits'), filters: ['filter_color', 'filter_price'],
    fields: { colorSwatches: true, vehicles: false }, categories: ['Cuisine', 'Décoration', 'Rangement', 'Linge de maison'],
  },
  {
    id: 'enfants', label: 'Bébé et enfants', hint: 'Vêtements par âge, jouets, puériculture', icon: Baby, siteType: 'boutique', photo: photo('enfants'), tint: '#0284c7',
    options: [
      { name: 'Âge', values: ['0-3 mois', '3-6 mois', '6-12 mois', '1-2 ans', '2-3 ans', '3-4 ans', '4-6 ans', '6-8 ans'] },
      { name: 'Couleur', values: ['Blanc', 'Rose', 'Bleu', 'Jaune', 'Vert', 'Gris'] },
    ],
    sections: STORE('new_arrivals', 'size_guide'), filters: ['filter_size', 'filter_color', 'filter_price'],
    fields: { colorSwatches: true, vehicles: false }, categories: ['Bébé', 'Fille', 'Garçon', 'Jouets', 'Puériculture'],
  },
  {
    id: 'gadgets', label: 'Gadgets et électronique', hint: 'Accessoires téléphone, audio, maison connectée', icon: Headphones, siteType: 'boutique', photo: photo('gadgets'), tint: '#1652f0',
    options: [{ name: 'Couleur', values: ['Noir', 'Blanc', 'Gris', 'Bleu', 'Rose'] }, { name: 'Modèle', values: ['iPhone', 'Samsung', 'Xiaomi', 'Universel'] }],
    sections: STORE('benefits', 'how_it_works'), filters: ['filter_color', 'filter_brand', 'filter_price'],
    fields: { colorSwatches: true, vehicles: false }, categories: ['Téléphone et accessoires', 'Audio', 'Montres connectées', 'Maison connectée'],
  },
  {
    id: 'auto', label: 'Pièces auto', hint: 'Recherche par marque, modèle et année', icon: Car, siteType: 'boutique', photo: photo('auto'), tint: '#b91c1c',
    options: [{ name: 'Position', values: ['Avant', 'Arrière', 'Gauche', 'Droite'] }, { name: 'État', values: ['Neuf', 'Occasion'] }],
    sections: STORE('vehicle_search'), filters: ['filter_vehicle', 'filter_brand', 'filter_price'],
    fields: { colorSwatches: false, vehicles: true }, categories: ['Freinage', 'Moteur', 'Éclairage', 'Carrosserie', 'Accessoires'],
  },
  {
    id: 'mono', label: 'Mono-produit (landing)', hint: 'Un produit gagnant, une page qui vend', icon: Target, siteType: 'landing', photo: photo('mono'), tint: '#ea580c',
    options: [{ name: 'Couleur', values: ['Noir', 'Blanc', 'Gris', 'Bleu', 'Rose'] }],
    sections: ['hero', 'benefits', 'gallery', 'how_it_works', 'trust', 'faq', 'delivery', 'whatsapp_button', 'footer'], filters: [],
    fields: { colorSwatches: true, vehicles: false }, categories: [],
  },
  {
    id: 'autre', label: 'Autre', hint: 'Sections et champs généraux, à vous de compléter', icon: Package, siteType: 'boutique', photo: photo('autre'), tint: '#475569',
    options: [], sections: GENERAL_SECTIONS, filters: ['filter_price'],
    fields: { colorSwatches: false, vehicles: false }, categories: [],
  },
]
export const profileOf = (id: StoreProfile | null | undefined) => PROFILES.find((p) => p.id === id) ?? PROFILES[PROFILES.length - 1]

export const SITE_TYPES: Array<{ id: SiteType; label: string; hint: string }> = [
  { id: 'landing', label: 'Landing page', hint: 'Une page pour un produit, idéale pour la pub' },
  { id: 'boutique', label: 'Boutique', hint: 'Catalogue, catégories, filtres et panier' },
  { id: 'both', label: 'Les deux', hint: 'Une boutique, et une landing page par produit' },
]

export const THEMES: Array<{ id: ThemeId; label: string; hint: string }> = [
  { id: 'impact', label: 'Impact', hint: 'Gros titres, bouton visible, pour la pub' },
  { id: 'essentiel', label: 'Essentiel', hint: 'Clair et simple, les produits d’abord' },
  { id: 'elegance', label: 'Élégance', hint: 'Aéré et raffiné, pour le haut de gamme' },
  { id: 'conversion', label: 'Conversion', hint: 'Formulaire de commande ouvert sur la page produit, pour vendre plus' },
  { id: 'editorial', label: 'Éditorial', hint: 'Style magazine, très épuré' },
  { id: 'vitrine', label: 'Vitrine', hint: 'Beaucoup de produits, promos visibles' },
  { id: 'naturel', label: 'Naturel', hint: 'Formes douces, tons crème et vert' },
  { id: 'tech', label: 'Tech', hint: 'Sombre et net, pour les gadgets' },
]

export const PALETTES: Array<{ id: string; label: string; colors: Colors }> = [
  { id: 'ocean', label: 'Océan', colors: { primary: '#1652f0', secondary: '#e8efff', button: '#1652f0', background: '#ffffff', text: '#1a1f36' } },
  { id: 'sahara', label: 'Sahara', colors: { primary: '#b45309', secondary: '#fdf3e7', button: '#d97706', background: '#fffbf5', text: '#3b2a1a' } },
  { id: 'menthe', label: 'Menthe', colors: { primary: '#047857', secondary: '#e7f6ef', button: '#059669', background: '#ffffff', text: '#12261e' } },
  { id: 'nuit', label: 'Nuit', colors: { primary: '#facc15', secondary: '#1f2937', button: '#facc15', background: '#111827', text: '#f9fafb' } },
  { id: 'rose', label: 'Rose', colors: { primary: '#be185d', secondary: '#fdf0f6', button: '#db2777', background: '#fffafc', text: '#3a1328' } },
  { id: 'or', label: 'Noir et or', colors: { primary: '#a16207', secondary: '#f5f0e6', button: '#1c1917', background: '#fcfaf6', text: '#1c1917' } },
  // The starting palettes of the styles (lib/store-styles.ts).
  { id: 'encre', label: 'Encre', colors: { primary: '#111111', secondary: '#f2f1ee', button: '#111111', background: '#ffffff', text: '#111111' } },
  { id: 'promo', label: 'Promo', colors: { primary: '#e11d48', secondary: '#fff1f2', button: '#e11d48', background: '#ffffff', text: '#18181b' } },
  { id: 'nature', label: 'Nature', colors: { primary: '#4d7c0f', secondary: '#e8edd9', button: '#4d7c0f', background: '#f7f3e8', text: '#2b2a1f' } },
  { id: 'neon', label: 'Néon', colors: { primary: '#38bdf8', secondary: '#141d38', button: '#38bdf8', background: '#0b1020', text: '#e5e7eb' } },
  { id: 'flamme', label: 'Flamme', colors: { primary: '#ea580c', secondary: '#fff1e6', button: '#ea580c', background: '#fffbf7', text: '#431407' } },
]
export const COLOR_LABELS: Record<ColorKey, string> = {
  primary: 'Principale', secondary: 'Secondaire', button: 'Boutons', background: 'Fond', text: 'Texte',
}
export const FONTS: Array<{ id: string; label: string; css: string }> = [
  { id: 'Cairo', label: 'Cairo', css: "'Cairo', system-ui, sans-serif" },
  { id: 'Poppins', label: 'Poppins', css: "'Poppins', system-ui, sans-serif" },
  { id: 'Playfair Display', label: 'Playfair Display', css: "'Playfair Display', Georgia, serif" },
]
export const FONTS_HREF = 'https://fonts.googleapis.com/css2?family=Cairo:wght@400;700;800&family=Playfair+Display:wght@400;700&family=Poppins:wght@400;600;800&display=swap'
export const fontCss = (f: string | null | undefined) => FONTS.find((x) => x.id === f)?.css ?? FONTS[0].css

export const SECTIONS: Array<{ id: string; label: string; hint: string }> = [
  { id: 'hero', label: 'Bannière d’accueil', hint: 'Grande image, titre et bouton Commander' },
  { id: 'benefits', label: 'Avantages', hint: 'Les points forts du produit' },
  { id: 'gallery', label: 'Galerie photos', hint: 'Toutes les photos du produit' },
  { id: 'how_it_works', label: 'Comment ça marche', hint: 'Commande, confirmation WhatsApp, livraison' },
  { id: 'vehicle_search', label: 'Recherche par véhicule', hint: 'Marque, modèle, année' },
  { id: 'categories', label: 'Catégories', hint: 'Vos catégories en vignettes' },
  { id: 'featured', label: 'Meilleures ventes', hint: 'Vos produits les plus vendus en haut de page' },
  { id: 'new_arrivals', label: 'Nouveautés', hint: 'Les derniers produits ajoutés' },
  { id: 'size_guide', label: 'Guide des tailles', hint: 'Aide le client à choisir sa taille' },
  { id: 'how_to_use', label: 'Conseils d’utilisation', hint: 'Comment utiliser le produit' },
  { id: 'banners', label: 'Bannières', hint: 'Images promo entre les sections' },
  { id: 'reviews', label: 'Avis clients', hint: 'Les derniers avis publiés, avec photos' },
  { id: 'trust', label: 'Confiance', hint: 'Paiement à la livraison, confirmation WhatsApp' },
  { id: 'faq', label: 'Questions fréquentes', hint: 'Livraison, paiement, retours' },
  { id: 'delivery', label: 'Livraison et retours', hint: 'Vos textes de livraison et de retour' },
  { id: 'whatsapp_button', label: 'Bouton WhatsApp', hint: 'Le client vous écrit en un clic' },
  { id: 'footer', label: 'Pied de page', hint: 'Nom, ville, contact et liens' },
]
export const FILTERS: Array<{ id: string; label: string }> = [
  { id: 'filter_price', label: 'Prix' },
  { id: 'filter_size', label: 'Taille / pointure' },
  { id: 'filter_color', label: 'Couleur' },
  { id: 'filter_gender', label: 'Homme / femme' },
  { id: 'filter_family', label: 'Famille olfactive' },
  { id: 'filter_vehicle', label: 'Véhicule compatible' },
  { id: 'filter_brand', label: 'Marque' },
]
/** Sections the Sections step shows for this niche (landing pages have no catalogue sections). */
export function sectionsFor(profile: StoreProfile, siteType: SiteType) {
  // « Avis clients » (Lot C) is offered to every niche, off until the merchant turns it on.
  const allowed = new Set([...profileOf(profile).sections, 'reviews'])
  const catalogue = ['categories', 'featured', 'new_arrivals', 'vehicle_search', 'banners', 'reviews']
  return SECTIONS.filter((s) => allowed.has(s.id) && (siteType !== 'landing' || !catalogue.includes(s.id)))
}
export const filtersFor = (profile: StoreProfile) => FILTERS.filter((f) => profileOf(profile).filters.includes(f.id))

/** store.sections key set when the merchant finished the wizard once: "Ma boutique" then opens as a
 *  management space (on every device). The API accepts any lowercase key in sections; the storefront
 *  only reads the section and filter ids it knows. */
export const SETUP_DONE_KEY = 'setup_done'

/** Sections + filters a niche turns on (every known key is written, so the store keeps the merchant's "off"). */
export function presetSections(profile: StoreProfile): Record<string, boolean> {
  const p = profileOf(profile)
  const on = new Set([...p.sections.filter((k) => !p.defaultOff?.includes(k)), ...p.filters])
  return Object.fromEntries([...SECTIONS.map((s) => s.id), ...FILTERS.map((f) => f.id)].map((k) => [k, on.has(k)]))
}

// Colour names → swatches (FR / EN / Darija / AR, clair / foncé, 2-3 colours): lib/store-colors.ts.
export { isColorOption, swatchOf } from './store-colors'

/** Every combination of the chosen option values (same order as the API's combinations()). */
export function combinations(defs: OptionDef[]): Array<Record<string, string>> {
  let out: Array<Record<string, string>> = [{}]
  for (const d of defs) out = out.flatMap((c) => d.values.map((v) => ({ ...c, [d.name]: v })))
  return out
}
export const comboKey = (defs: OptionDef[], o: Record<string, string>) => defs.map((d) => o[d.name] ?? '').join('\u0000')

export const STATUS_LABEL: Record<StoreStatus, { label: string; color: string }> = {
  draft: { label: 'Brouillon', color: 'var(--text-muted)' },
  pending: { label: 'En attente de vérification', color: 'var(--warning)' },
  online: { label: 'En ligne', color: 'var(--success)' },
  suspended: { label: 'Suspendue', color: 'var(--destructive)' },
}

// ─── Plans (tenants.plan) ────────────────────────────────────────────────────

export type Plan = 'demarrage' | 'croissance'
export const PLAN_LABEL: Record<Plan, string> = { demarrage: 'Démarrage', croissance: 'Croissance' }
/** Both plans: 5 DH per delivered order (sellio/apps/api/src/modules/agents/sellio-knowledge.ts). */
export const PLAN_PRICE_DH = 5
/** Plan Démarrage: deliveries offered at the activation (FREE_DELIVERIES_ON_ACTIVATION of the API). */
export const FREE_DELIVERIES_ON_ACTIVATION = 20
/** Welcome credits of plan Croissance (welcomeCredits() of the API auth routes). */
export const CROISSANCE_WELCOME_CREDITS_DH = 250
/** Lowest recharge: Démarrage from 100 DH (more when orders are held), Croissance 250 DH. */
export const PLAN_MIN_RECHARGE_DH: Record<Plan, number> = { demarrage: 100, croissance: 250 }
/**
 * Where a new account lands: Démarrage without a website → its Sellio store; with a website
 * (Démarrage or Croissance) → « Sites », to connect Shopify / YouCan / WooCommerce.
 */
export const signupRedirect = (plan: Plan, hasSite: boolean | null): '/store' | '/integrations' =>
  plan === 'demarrage' && !hasSite ? '/store' : '/integrations'
/**
 * Plans a NEW account can pick at signup. Croissance is « Bientôt » (closed to new accounts; the API
 * refuses it too unless CROISSANCE_SIGNUP_OPEN=true). Existing Croissance accounts are unchanged.
 */
export const PLAN_OPEN_AT_SIGNUP: Record<Plan, boolean> = { demarrage: true, croissance: false }
export const parsePlan = (v: unknown): Plan | null => {
  const s = String(v ?? '').trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
  return s === 'demarrage' || s === 'croissance' ? s : null
}
