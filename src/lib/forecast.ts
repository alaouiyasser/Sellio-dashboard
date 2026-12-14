// Prévisions: types of GET /api/forecast (sellio/apps/api/src/modules/forecast/forecast.ts), labels, the stock
// settings kept in the browser, and small formatting helpers. Pure (no imports): tested by tests/forecast.test.mjs.

export type Horizon = 7 | 30
export const HORIZONS: Horizon[] = [7, 30]
export type Confidence = 'none' | 'low' | 'medium' | 'high'
export type StockStatus = 'out' | 'order_now' | 'soon' | 'ok' | 'no_sales'

export const LEAD_DEFAULT = 7
export const COVER_DEFAULT = 30
export const LEAD_MAX = 120
export const COVER_MAX = 180

export interface ProductForecast {
  name: string
  ref: string | null
  orders28: number
  units28: number
  units7: number
  trend: number | null
  pace: number
  ratesFrom: 'product' | 'store' | null
  confirmation: number | null
  delivery: number | null
  unitRevenue: number | null
  expected: { orders: number; units: number; confirmed: number | null; delivered: number | null; cash: number | null }
  confidence: Confidence
}

export interface StockForecast {
  variantId: string; productId: string; productName: string; variant: string | null; sku: string | null
  image: string | null; stock: number; price: number
  confirmed28: number; confirmed7: number; pace: number
  daysLeft: number | null; stockoutOn: string | null; orderBy: string | null; toOrder: number; status: StockStatus
}

export interface Forecast {
  generatedAt: string
  today: string
  params: { horizon: Horizon; leadDays: number; coverDays: number }
  basis: { orders28: number; ordersPrev: number; trend: number | null }
  rates: { confirmation: number | null; delivery: number | null }
  confidence: Confidence
  totals: { orders: number; units: number; confirmed: number | null; delivered: number | null; cash: number | null }
  products: ProductForecast[]
  stock: null | {
    summary: { variants: number; out: number; order_now: number; soon: number; ok: number; no_sales: number }
    items: StockForecast[]
  }
}

export const CONFIDENCE_LABEL: Record<Confidence, string> = {
  none: 'Pas de données',
  low: 'Indicative',
  medium: 'Correcte',
  high: 'Fiable',
}

export const CONFIDENCE_HINT: Record<Confidence, string> = {
  none: 'Aucune commande ces 4 dernières semaines.',
  low: 'Moins de 10 commandes ces 4 dernières semaines : à prendre comme un ordre de grandeur.',
  medium: 'Entre 10 et 40 commandes ces 4 dernières semaines.',
  high: 'Plus de 40 commandes ces 4 dernières semaines.',
}

export const STOCK_LABEL: Record<StockStatus, string> = {
  out: 'En rupture',
  order_now: 'À commander maintenant',
  soon: 'À commander bientôt',
  ok: 'Suffisant',
  no_sales: 'Pas de vente récente',
}

export const STOCK_TONE: Record<StockStatus, 'danger' | 'warning' | 'success' | 'muted'> = {
  out: 'danger', order_now: 'danger', soon: 'warning', ok: 'success', no_sales: 'muted',
}

/** Filters of the stock table: « À commander » groups the rupture and the urgent lines. */
export type StockFilter = 'all' | 'urgent' | 'soon' | 'ok' | 'no_sales'
export const STOCK_FILTERS: StockFilter[] = ['all', 'urgent', 'soon', 'ok', 'no_sales']
export const STOCK_FILTER_LABEL: Record<StockFilter, string> = {
  all: 'Tout', urgent: 'À commander', soon: 'Bientôt', ok: 'Suffisant', no_sales: 'Sans vente',
}

export function matchesStockFilter(status: StockStatus, f: StockFilter): boolean {
  if (f === 'all') return true
  if (f === 'urgent') return status === 'out' || status === 'order_now'
  return status === f
}

export function countFor(summary: NonNullable<Forecast['stock']>['summary'], f: StockFilter): number {
  if (f === 'all') return summary.variants
  if (f === 'urgent') return summary.out + summary.order_now
  return summary[f]
}

// ─── Stock settings (supplier delay, days to cover), kept in this browser ─────────────────────

export const SETTINGS_KEY = 'sellio-forecast-stock'

export interface StockSettings { leadDays: number; coverDays: number }

const int = (v: unknown, min: number, max: number): number | null => {
  const n = typeof v === 'string' ? (v.trim() === '' ? NaN : Number(v)) : Number(v)
  return Number.isInteger(n) && n >= min && n <= max ? n : null
}

/** A typed delay: whole days 0..120, else null (the field shows an error). */
export const parseLead = (v: unknown) => int(v, 0, LEAD_MAX)
/** Days to cover: whole days 1..180, else null. */
export const parseCover = (v: unknown) => int(v, 1, COVER_MAX)

export function readSettings(raw: string | null | undefined): StockSettings {
  let o: { leadDays?: unknown; coverDays?: unknown } | null = null
  try { o = raw ? JSON.parse(raw) : null } catch { o = null }
  return { leadDays: parseLead(o?.leadDays) ?? LEAD_DEFAULT, coverDays: parseCover(o?.coverDays) ?? COVER_DEFAULT }
}

export const writeSettings = (s: StockSettings) => JSON.stringify({ leadDays: s.leadDays, coverDays: s.coverDays })

export function forecastQuery(horizon: Horizon, s: StockSettings): string {
  return `?horizon=${horizon}&leadDays=${s.leadDays}&coverDays=${s.coverDays}`
}

// ─── Formatting ───────────────────────────────────────────────────────────────────────────────

/** 0.876 → « 88 % »; null → « — ». */
export const pctText = (rate: number | null) => (rate === null ? '—' : `${Math.round(rate * 100)} %`)

/** +12.5 → « +13 % », −40 → « −40 % », 0 → « = », null → null (nothing to compare). */
export function trendText(t: number | null): string | null {
  if (t === null) return null
  const r = Math.round(t)
  if (r === 0) return '='
  return `${r > 0 ? '+' : '−'}${Math.abs(r)} %`
}

export const trendTone = (t: number | null): 'up' | 'down' | 'flat' | null =>
  t === null ? null : Math.round(t) > 0 ? 'up' : Math.round(t) < 0 ? 'down' : 'flat'

/** A forecast count: whole numbers from 10 up, one decimal below (0.4 order is not 0). */
export function countText(n: number | null, locale = 'fr-MA'): string {
  if (n === null) return '—'
  const v = Math.abs(n) >= 10 ? Math.round(n) : Math.round(n * 10) / 10
  return new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(v)
}

/** Units a day as the merchant reads it: « 2,5 / jour », or « 1 tous les 4 jours » under one a day. */
export function paceParts(pace: number): { kind: 'none' } | { kind: 'per_day'; value: number } | { kind: 'every'; days: number } {
  if (!(pace > 0)) return { kind: 'none' }
  if (pace >= 1) return { kind: 'per_day', value: Math.round(pace * 10) / 10 }
  return { kind: 'every', days: Math.max(2, Math.round(1 / pace)) }
}

/** Days left as a whole number of days, rounded down (6.8 days left: the 7th day runs short). */
export const daysLeftWhole = (d: number | null) => (d === null ? null : Math.max(0, Math.floor(d)))

/** Days between two YYYY-MM-DD days (b − a). */
export function daysBetween(a: string, b: string): number {
  return Math.round((Date.parse(`${b.slice(0, 10)}T00:00:00Z`) - Date.parse(`${a.slice(0, 10)}T00:00:00Z`)) / 86_400_000)
}

/** Lines of the CSV of « Quantités à commander »: one per variant to order, separated by ;. */
export function orderListCsv(items: StockForecast[], headers: string[]): string {
  const esc = (v: unknown) => {
    const s = String(v ?? '')
    return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
  }
  const rows = items.filter((i) => i.toOrder > 0).map((i) => [i.productName, i.variant ?? '', i.sku ?? '', i.stock, i.toOrder, i.orderBy ?? ''])
  return [headers, ...rows].map((r) => r.map(esc).join(';')).join('\n')
}
