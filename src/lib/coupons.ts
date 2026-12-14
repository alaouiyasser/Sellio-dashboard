// Promo codes of the merchant's Sellio store: pure rules shared by the « Codes promo » page and the store's order
// form. Same rules as the API (sellio/apps/api/src/modules/coupons/coupons.ts): the API decides, this only helps
// the merchant and the buyer type something the API will accept. No imports: tested by node --test.

export type CouponKind = 'percent' | 'amount' | 'free_shipping'
export type CouponState = 'active' | 'paused' | 'scheduled' | 'ended' | 'exhausted'

export interface CouponStats { uses: number; discount: number; revenue: number; delivered: number; deliveredRevenue: number; canceled: number }
export interface Coupon {
  id: string; code: string; kind: CouponKind; value: number | null; minSubtotal: number | null
  maxUses: number | null; usesPerCustomer: number | null; startsAt: string | null; endsAt: string | null
  productIds: string[]; note: string | null; active: boolean; createdAt: string | null
  state: CouponState; stats: CouponStats
}
export interface CouponList { ready: boolean; max: number; storeSlug: string | null; coupons: Coupon[] }
export interface CouponOrder {
  orderId: string | null; externalId: string; customerName: string | null; phone: string | null
  status: string; total: number | null; discount: number; usedAt: string; givenBack: boolean
}
export interface OrderCoupon { code: string; discount: number; freeShipping: boolean; givenBack: boolean }

export const COUPON_LIMITS = { percentMax: 90, amountMax: 100_000, minSubtotalMax: 1_000_000, usesMax: 1_000_000, perCustomerMax: 100, note: 80 } as const
export const CODE_RE = /^[A-Z0-9_-]{3,30}$/

/** What was typed → the stored form (no spaces, upper case); not a valid code → null. */
export function normalizeCode(v: unknown): string | null {
  const s = String(v ?? '').normalize('NFKC').replace(/\s+/g, '').toUpperCase().slice(0, 40)
  return CODE_RE.test(s) ? s : null
}

/** Live clean-up while the merchant types a code: upper case, only the allowed characters, 30 at most. */
export const typedCode = (v: string) => v.normalize('NFKC').toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 30)

/** ?code=XYZ of a store link → the code to apply; anything else → null. */
export function codeFromSearch(search: string | null | undefined): string | null {
  try { return normalizeCode(new URLSearchParams(search ?? '').get('code')) } catch { return null }
}

/** Where the store keeps the buyer's code for this tab (sessionStorage), per store. */
export const couponStorageKey = (slug: string) => `sellio-coupon:${slug}`

/** The link the merchant shares: their store opens with the code already in the order form. */
export const shareLink = (slug: string, code: string) => `https://${slug}.sellioagency.store/?code=${encodeURIComponent(code)}`

/** A suggestion for a new code: easy to read aloud (no 0/O, 1/I), e.g. PROMO-7KX3. */
export function suggestCode(prefix = 'PROMO', rand: () => number = Math.random): string {
  const abc = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  let s = ''
  for (let i = 0; i < 4; i++) s += abc[Math.floor(rand() * abc.length) % abc.length]
  return `${prefix}-${s}`
}

/** French labels (translated by the page with tx). */
export const STATE_LABEL: Record<CouponState, string> = {
  active: 'Actif', paused: 'En pause', scheduled: 'Programmé', ended: 'Expiré', exhausted: 'Limite atteinte',
}
export const KIND_LABEL: Record<CouponKind, string> = {
  percent: 'Pourcentage', amount: 'Montant fixe', free_shipping: 'Livraison offerte',
}

const num = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(2).replace(/\.?0+$/, ''))
/** « -20 % », « -50 DH », « Livraison offerte »: what the code gives, short. */
export function valueText(c: { kind: CouponKind; value: number | null }): string {
  if (c.kind === 'percent') return `-${num(c.value ?? 0)} %`
  if (c.kind === 'amount') return `-${num(c.value ?? 0)} DH`
  return 'Livraison offerte'
}

/** Number typed by the merchant (spaces, comma accepted). '' → null (no value); not a number → NaN. */
export function parseNumber(v: string): number | null {
  const s = v.replace(/\s+/g, '').replace(',', '.')
  if (s === '') return null
  return /^\d+(\.\d{1,2})?$/.test(s) ? Number(s) : Number.NaN
}

/** Form of the create / edit dialog, as typed. Dates are datetime-local values (the merchant's own time). */
export interface CouponForm {
  code: string; kind: CouponKind; value: string; minSubtotal: string; maxUses: string; usesPerCustomer: string
  startsAt: string; endsAt: string; productIds: string[]; note: string; active: boolean
}
export type CouponField = 'code' | 'value' | 'min_subtotal' | 'max_uses' | 'uses_per_customer' | 'starts_at' | 'ends_at' | 'product_ids' | 'note'

export const emptyForm = (code = ''): CouponForm => ({
  code, kind: 'percent', value: '', minSubtotal: '', maxUses: '', usesPerCustomer: '1', startsAt: '', endsAt: '', productIds: [], note: '', active: true,
})

/** datetime-local value (local time) ↔ ISO. */
export function localToIso(v: string): string | null | undefined {
  if (!v) return null
  const d = new Date(v)
  return Number.isNaN(d.getTime()) ? undefined : d.toISOString()
}
export function isoToLocal(iso: string | null | undefined): string {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`
}

export const formOf = (c: Coupon): CouponForm => ({
  code: c.code, kind: c.kind, value: c.value == null ? '' : String(c.value), minSubtotal: c.minSubtotal == null ? '' : String(c.minSubtotal),
  maxUses: c.maxUses == null ? '' : String(c.maxUses), usesPerCustomer: c.usesPerCustomer == null ? '' : String(c.usesPerCustomer),
  startsAt: isoToLocal(c.startsAt), endsAt: isoToLocal(c.endsAt), productIds: [...c.productIds], note: c.note ?? '', active: c.active,
})

const wholeOrNull = (v: string, max: number, min = 1): number | null | undefined => {
  const n = parseNumber(v)
  if (n === null) return null
  return Number.isInteger(n) && n >= min && n <= max ? n : undefined
}

/**
 * The form → the API body, with the same checks as the API (French messages, translated by the page).
 * usesPerCustomer empty = no limit per customer.
 */
export function bodyOf(f: CouponForm): { ok: true; body: Record<string, unknown> } | { ok: false; field: CouponField; message: string } {
  const code = normalizeCode(f.code)
  if (!code) return { ok: false, field: 'code', message: 'Code de 3 à 30 caractères : lettres, chiffres, - ou _' }
  let value: number | null = null
  if (f.kind !== 'free_shipping') {
    const n = parseNumber(f.value)
    if (f.kind === 'percent') {
      if (n === null || !Number.isInteger(n) || n < 1 || n > COUPON_LIMITS.percentMax) return { ok: false, field: 'value', message: 'Pourcentage entre 1 et 90' }
    } else if (n === null || !(n > 0) || n > COUPON_LIMITS.amountMax) return { ok: false, field: 'value', message: 'Indiquez le montant de la réduction' }
    value = n
  }
  const min = parseNumber(f.minSubtotal)
  if (Number.isNaN(min) || (min !== null && (min < 0 || min > COUPON_LIMITS.minSubtotalMax))) return { ok: false, field: 'min_subtotal', message: 'Montant minimum invalide' }
  if (f.kind === 'amount' && min !== null && min > 0 && value !== null && value > min) return { ok: false, field: 'value', message: 'La réduction dépasse le montant minimum de commande' }
  const maxUses = wholeOrNull(f.maxUses, COUPON_LIMITS.usesMax)
  if (maxUses === undefined) return { ok: false, field: 'max_uses', message: 'Nombre d’utilisations invalide' }
  const perCustomer = wholeOrNull(f.usesPerCustomer, COUPON_LIMITS.perCustomerMax)
  if (perCustomer === undefined) return { ok: false, field: 'uses_per_customer', message: 'Utilisations par client entre 1 et 100' }
  const startsAt = localToIso(f.startsAt)
  if (startsAt === undefined) return { ok: false, field: 'starts_at', message: 'Date de début invalide' }
  const endsAt = localToIso(f.endsAt)
  if (endsAt === undefined) return { ok: false, field: 'ends_at', message: 'Date de fin invalide' }
  if (startsAt && endsAt && new Date(endsAt) <= new Date(startsAt)) return { ok: false, field: 'ends_at', message: 'La date de fin doit être après la date de début' }
  const note = f.note.replace(/\s+/g, ' ').trim().slice(0, COUPON_LIMITS.note)
  return {
    ok: true,
    body: {
      code, kind: f.kind, value, min_subtotal: min && min > 0 ? min : null, max_uses: maxUses, uses_per_customer: perCustomer,
      starts_at: startsAt, ends_at: endsAt, product_ids: f.productIds.length ? [...new Set(f.productIds)] : null, note: note || null, active: f.active,
    },
  }
}

/** One line on what the code does, for the list: « -20 % · dès 300 DH · 3 produits ». */
export function conditionsText(c: Pick<Coupon, 'minSubtotal' | 'productIds'>): { min: number | null; products: number } {
  return { min: c.minSubtotal && c.minSubtotal > 0 ? c.minSubtotal : null, products: c.productIds.length }
}

/** Share of the code's orders that were delivered (null when none was placed). */
export const deliveredRate = (s: CouponStats): number | null => (s.uses > 0 ? Math.round((s.delivered / s.uses) * 100) : null)

/** Sorting of the list: usable codes first, then the newest. */
const ORDER: Record<CouponState, number> = { active: 0, scheduled: 1, paused: 2, exhausted: 3, ended: 4 }
export function sortCoupons(list: Coupon[]): Coupon[] {
  return [...list].sort((a, b) => ORDER[a.state] - ORDER[b.state] || String(b.createdAt ?? '').localeCompare(String(a.createdAt ?? '')))
}

/** The promo code part of the store's shipping quote (POST /s/<slug>/shipping-quote → coupon). */
export type QuoteCoupon =
  | { ok: true; code: string; kind: CouponKind; discount: number; freeShipping: boolean }
  | { ok: false; message: string; reason?: string; minSubtotal?: number }

/** What the store's form may send with the order: only a code the latest quote accepted, or one not checked yet. */
export function couponToSend(code: string | null, quoteCoupon: QuoteCoupon | null | undefined): string | null {
  if (!code) return null
  if (quoteCoupon && !quoteCoupon.ok) return null
  return code
}
