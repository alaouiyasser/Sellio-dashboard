// Encaissements page (COD cash): types of /api/cod-cash (sellio/apps/api/src/modules/cod-cash/cod-cash.service.ts),
// labels (French keys, translated with tx() by the page) and small rules shared with the tests.
// No imports: tested with `node --test` (tests/cash.test.mjs).

export type CashState = 'unpaid' | 'paid' | 'all'
export const CASH_STATES: readonly CashState[] = ['unpaid', 'paid', 'all']
/** carrier key of orders delivered without a carrier (the merchant's own delivery). */
export const NO_CARRIER = 'none'
/** Most parcels in one payment (same limit as the API and the SQL). */
export const MAX_ORDERS = 2000
export const REFERENCE_MAX = 80
export const NOTE_MAX = 200
export const LATE_DAYS_DEFAULT = 7
export const LATE_DAYS_MIN = 1
export const LATE_DAYS_MAX = 90

/** A late delay typed by the merchant: whole days within the bounds; null = not valid. */
export function parseLateDays(v: string, min = LATE_DAYS_MIN, max = LATE_DAYS_MAX): number | null {
  if (!/^\d{1,3}$/.test(v.trim())) return null
  const n = Number(v.trim())
  return n >= min && n <= max ? n : null
}

export interface CashRow {
  id: string; ref: string; source: string | null; customerName: string | null; city: string | null
  amount: number; carrier: string; trackingCode: string | null
  deliveredAt: string | null; days: number | null; late: boolean
  paid: boolean; paidAt: string | null; settlementId: string | null
}
export interface CarrierCash {
  carrier: string
  /** Days after delivery when an unpaid parcel of this carrier is late (the merchant's setting, else 7). */
  lateDays: number
  unpaidCount: number; unpaidAmount: number; lateCount: number; lateAmount: number; oldestDays: number | null
  paidCount: number; paidAmount: number
}
export interface Settlement {
  id: string; carrier: string; kind: 'payment' | 'opening'; receivedOn: string; amount: number; codTotal: number
  fees: number; ordersCount: number; reference: string | null; note: string | null; createdAt: string; canceledAt: string | null
}
export interface CashPage {
  /** false until the COD cash SQL runs: the page shows what is owed, recording a payment is not possible yet. */
  ready: boolean
  state: CashState
  carrier: string | null
  /** Default late delay, and the bounds of the per-carrier setting. */
  lateDays: number; lateDaysMin: number; lateDaysMax: number
  totals: Omit<CarrierCash, 'carrier'>
  carriers: CarrierCash[]
  truncated: boolean; total: number; amount: number; limit: number
  items: CashRow[]
  settlements: Settlement[]
}
export interface MatchResult {
  carrier: string; codes: number; items: CashRow[]; amount: number
  otherCarrier: Array<{ code: string; carrier: string; ref: string }>
  alreadyPaid: Array<{ code: string; ref: string }>
  ambiguous: string[]; notDelivered: string[]; unknown: string[]
}
export interface RecordResult { id: string; orders: number; codTotal: number; amount: number; fees: number; unchanged: boolean }
export interface OpeningResult { carrier: string; orders: number; codTotal: number; remaining: number }
export interface LateDaysResult { carrier: string; lateDays: number }
export interface CancelResult { id: string; orders: number; unchanged: boolean }

export const STATE_LABEL: Record<CashState, string> = { unpaid: 'À encaisser', paid: 'Payés', all: 'Tous' }
export const EMPTY_TEXT: Record<CashState, string> = {
  unpaid: 'Rien à encaisser : vos transporteurs vous ont payé toutes les commandes livrées.',
  paid: 'Aucun colis marqué payé pour le moment. Enregistrez le versement de votre transporteur pour suivre ce qu’il vous a payé.',
  all: 'Aucune commande livrée pour le moment. Dès qu’un colis est livré, l’argent encaissé par le transporteur apparaît ici.',
}

const CARRIER_NAME: Record<string, string> = {
  ozon: 'Ozon Express', sendit: 'Sendit', ameex: 'Ameex', coliix: 'Coliix', elite: 'Elite Delivery',
  yalidine: 'Yalidine', maystro: 'Maystro', guepex: 'Guepex', amana: 'Amana', aramex: 'Aramex', cathedis: 'Cathedis',
}
/** Name of a carrier key as merchants know it ("ozon" → "Ozon Express"); 'none' → the French key « Sans transporteur ». */
export function carrierName(id: string | null | undefined): string {
  const k = String(id ?? '').trim()
  if (!k || k === NO_CARRIER) return 'Sans transporteur'
  return CARRIER_NAME[k.toLowerCase()] ?? k.charAt(0).toUpperCase() + k.slice(1)
}

export const round2 = (n: number) => Math.round((Number(n) || 0) * 100) / 100

/** An amount typed by the merchant ("1 250,50" or "1250.5"). null = not a valid amount. */
export function parseAmount(v: string): number | null {
  const s = v.replace(/[\s  ]/g, '').replace(',', '.')
  if (!/^\d+(\.\d{0,2})?$/.test(s)) return null
  const n = Number(s)
  return Number.isFinite(n) && n < 100_000_000 ? round2(n) : null
}

/** Cash the carrier collected for these parcels, the amount it paid, and what it kept (negative = paid more). */
export function paymentMath(rows: Array<{ amount: number }>, received: number | null) {
  const cod = round2(rows.reduce((s, r) => s + (Number(r.amount) || 0), 0))
  const fees = received === null ? null : round2(cod - received)
  return { cod, fees, feesPct: fees === null || cod <= 0 ? null : Math.round((fees / cod) * 1000) / 10 }
}

/** The parcels that can go in one payment: unpaid, all of one carrier. */
export function selectionState(rows: CashRow[]): { ok: true; carrier: string } | { ok: false; reason: 'empty' | 'mixed' | 'paid' | 'too_many' } {
  if (!rows.length) return { ok: false, reason: 'empty' }
  if (rows.some((r) => r.paid)) return { ok: false, reason: 'paid' }
  if (rows.length > MAX_ORDERS) return { ok: false, reason: 'too_many' }
  const carriers = new Set(rows.map((r) => r.carrier))
  return carriers.size === 1 ? { ok: true, carrier: rows[0]!.carrier } : { ok: false, reason: 'mixed' }
}

/** Adds rows to a selection (by id), keeping the order and never twice. */
export function mergeRows(a: CashRow[], b: CashRow[]): CashRow[] {
  const seen = new Set(a.map((r) => r.id))
  return [...a, ...b.filter((r) => !seen.has(r.id) && (seen.add(r.id), true))]
}

/** An idempotency key for one payment (the same key sent twice records it once). */
export function newPaymentId(c: { randomUUID?: () => string } | undefined = globalThis.crypto): string {
  if (c?.randomUUID) return c.randomUUID()
  const h = () => Math.floor(Math.random() * 0x10000).toString(16).padStart(4, '0')
  return `${h()}${h()}-${h()}-4${h().slice(1)}-${((Math.random() * 4) | 8).toString(16)}${h().slice(1)}-${h()}${h()}${h()}`
}
