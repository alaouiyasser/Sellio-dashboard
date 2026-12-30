// Store reviews (Lot C), shapes and pure helpers shared by the store pages, the review page and the dashboard.
// API: sellio/apps/api/src/modules/reviews (reviews.ts rules, reviews.service.ts data).

/** A published review as the store shows it (never the customer's phone or full name). */
export interface PublicReview {
  id: string; author_name: string; city: string | null; rating: number; body: string; photos: string[]
  verified: boolean; review_date: string
}
/** Home section « Avis clients »: a review with its product. */
export interface HomeReview extends PublicReview { product: { name: string; slug: string } }

/**
 * Rating of a product from its published reviews (what the page and cards show).
 * structured: the JSON-LD aggregateRating, null when a merchant-entered review is published (never in structured
 * data); otherwise every published review is a verified customer one and it equals { avg, count }.
 */
export interface ProductRating { avg: number; count: number; structured: { avg: number; count: number } | null }

export const ratingOf = (r: unknown): ProductRating | null => {
  if (!r || typeof r !== 'object') return null
  const x = r as Record<string, unknown>
  const avg = Number(x.avg), count = Number(x.count)
  if (!(count > 0) || !(avg >= 1 && avg <= 5)) return null
  const s = x.structured as Record<string, unknown> | null | undefined
  const structured = s && Number(s.count) > 0 && Number(s.avg) >= 1 && Number(s.avg) <= 5 ? { avg: Number(s.avg), count: Number(s.count) } : null
  return { avg, count, structured }
}

/** "4,5" (French decimal comma). */
export const fmtRating = (n: number) => (Math.round(n * 10) / 10).toLocaleString('fr-FR', { minimumFractionDigits: n % 1 ? 1 : 0, maximumFractionDigits: 1 })

/** "12 avis" / "1 avis". */
export const reviewsCountLabel = (n: number) => `${n} avis`

/** "10 décembre 2026" from "2026-12-10". */
export function fmtReviewDate(d: string): string {
  const t = Date.parse(`${d}T12:00:00Z`)
  return Number.isNaN(t) ? '' : new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(t)
}

/**
 * schema.org Product for the product page. aggregateRating only from `rating.structured` (verified customer reviews,
 * equal to the visible rating); omitted otherwise. Offers in MAD, availability from the variants.
 */
export function productJsonLd(p: {
  name: string; description: string | null; images: string[]; price: number; reference: string | null
  variants: Array<{ price: number; inStock: boolean }>; rating?: unknown; pack?: { available: boolean } | null
}, url: string): Record<string, unknown> {
  const prices = p.variants.length ? p.variants.map((v) => Number(v.price)).filter((n) => n > 0) : [Number(p.price)]
  const inStock = p.pack ? p.pack.available : p.variants.length ? p.variants.some((v) => v.inStock) : true
  const low = Math.min(...prices), high = Math.max(...prices)
  const ld: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: p.name,
    ...(p.description && { description: p.description.replace(/\s+/g, ' ').trim().slice(0, 5000) }),
    ...(p.images?.length && { image: p.images.slice(0, 10) }),
    ...(p.reference && { sku: p.reference }),
    offers: low === high
      ? { '@type': 'Offer', priceCurrency: 'MAD', price: low, availability: `https://schema.org/${inStock ? 'InStock' : 'OutOfStock'}`, url }
      : { '@type': 'AggregateOffer', priceCurrency: 'MAD', lowPrice: low, highPrice: high, offerCount: prices.length, availability: `https://schema.org/${inStock ? 'InStock' : 'OutOfStock'}`, url },
  }
  const s = ratingOf(p.rating)?.structured
  if (s) ld.aggregateRating = { '@type': 'AggregateRating', ratingValue: s.avg, reviewCount: s.count, bestRating: 5, worstRating: 1 }
  return ld
}

/** JSON for a <script type="application/ld+json">: "<" escaped so a text can never close the tag. */
export const jsonLdText = (v: unknown) => JSON.stringify(v).replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026')

// ─── Review page (/avis/<token>) ─────────────────────────────────────────────

export type ReviewLinkState = 'open' | 'not_yet' | 'closed' | 'expired'
export interface ReviewPageData {
  storeName: string; state: ReviewLinkState; message?: string
  items: Array<{ productId: string; name: string; image: string | null; reviewed: boolean }>
  prefill: { authorName: string; city: string }
}
export const REVIEW_TEXT_MAX = 1500
export const REVIEW_PHOTOS_MAX = 4

/** Same rule as the API (looksLikeSpam): a link or a phone number in the text is refused. */
export function looksLikeSpam(s: string): boolean {
  if (/(https?:\/\/|www\.|\bwa\.me\b|\bt\.me\b|bit\.ly|[a-z0-9-]{2,}\.(com|ma|net|org|io|co|me|ly|link|shop|store|xyz|info|biz|app|site|online|fr)\b)/i.test(s)) return true
  return /(\d[\s.-]?){8,}/.test(s)
}

// ─── Dashboard ───────────────────────────────────────────────────────────────

export type ReviewStatus = 'pending' | 'published' | 'hidden' | 'rejected'
export interface MerchantReview {
  id: string; product_id: string; order_id: string | null; source: 'merchant' | 'customer'; status: ReviewStatus
  author_name: string; city: string | null; rating: number; body: string; photos: string[]; verified: boolean
  review_date: string; position: number; approved_at: string | null; created_at: string; order_status: string | null
}
export interface MerchantReviewInput {
  productId?: string; authorName?: string; city?: string | null; rating?: number; body?: string; photos?: string[]
  reviewDate?: string; status?: ReviewStatus; position?: number
}

/** A customer review can be published only while its order is delivered (the API answers 409 otherwise). */
export const canPublish = (r: Pick<MerchantReview, 'source' | 'verified' | 'order_status'>) =>
  r.source === 'merchant' || r.verified || r.order_status === 'delivered'
