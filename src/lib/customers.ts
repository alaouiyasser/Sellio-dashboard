// « Analyse clients » (/clients) and « Agent IA » (/agent-ia): types and pure helpers, no runtime imports
// (tested by tests/customers.test.mjs). API calls: lib/customers-api.ts.

export type Segment = 'blocked' | 'risky' | 'loyal' | 'new' | 'regular'

export interface CustomerRow {
  key: string; phone: string; name: string | null; city: string | null
  orders: number; confirmed: number; delivered: number; returned: number; cancelled: number; open: number
  spent: number; lastOrderAt: string | null; firstOrderAt: string | null
  deliveryRate: number | null; returnRate: number | null
  blocked: boolean; segment: Segment; rating: number | null
}
export interface CustomerTotals { customers: number; repeat: number; loyal: number; risky: number; blocked: number; spent: number }
export interface CustomerOrder {
  id: string; created_at: string; status: string; total: number | null; product: string | null; city: string | null
  carrier: string | null; cancellation_reason: string | null
}
export interface CustomerFeedback { kind: string; rating: number | null; comment: string | null; product: string | null; at: string | null }

export interface AgentStats {
  days: number; from: string; to: string
  agent: {
    received: number; confirmed: number; cancelled: number; handedOff: number; waiting: number; delivered: number; returned: number
    confirmationRate: number | null; cancelRate: number | null; deliveryRate: number | null; medianConfirmMinutes: number | null
  }
  manual: { received: number; confirmed: number; confirmationRate: number | null }
  previous: { received: number; confirmed: number; confirmationRate: number | null }
  messages: { sent: number; received: number }
  understood: { replies: number; understood: number; rate: number | null }
  spent: { dh: number; confirmations: number }
  daily: { day: string; received: number; confirmed: number; cancelled: number }[]
}

// ─── pure helpers ────────────────────────────────────────────────────────────

/** French source labels (translated with tx() at render) and the tone of each segment. */
export const SEGMENTS: Record<Segment, { label: string; hint: string; tone: 'positive' | 'negative' | 'neutral' | 'info' }> = {
  loyal: { label: 'Fidèle', hint: 'Au moins 2 commandes livrées', tone: 'positive' },
  new: { label: 'Nouveau', hint: 'Une seule commande', tone: 'info' },
  regular: { label: 'Régulier', hint: 'Plusieurs commandes', tone: 'neutral' },
  risky: { label: 'À risque', hint: 'Au moins 2 retours, ou la moitié de ses colis retournés', tone: 'negative' },
  blocked: { label: 'Bloqué', hint: 'Dans « Clients bloqués »', tone: 'negative' },
}

export type CustomerSort = 'recent' | 'orders' | 'spent' | 'returns'
export type CustomerFilter = 'all' | Segment

const digits = (s: string) => s.replace(/\D/g, '')

/** Search on name, phone (any spelling: 06…, +212…, 212…) or city; then filter by segment; then sort. */
export function filterCustomers(rows: CustomerRow[], q: string, filter: CustomerFilter, sort: CustomerSort): CustomerRow[] {
  const text = q.trim().toLowerCase()
  const num = digits(q).replace(/^0+/, '').replace(/^212/, '')
  const out = rows.filter((r) => {
    if (filter !== 'all' && r.segment !== filter) return false
    if (!text) return true
    if (num.length >= 3 && digits(r.phone).includes(num)) return true
    return (r.name ?? '').toLowerCase().includes(text) || (r.city ?? '').toLowerCase().includes(text)
  })
  const time = (r: CustomerRow) => (r.lastOrderAt ? Date.parse(r.lastOrderAt) : 0)
  const by: Record<CustomerSort, (a: CustomerRow, b: CustomerRow) => number> = {
    recent: (a, b) => time(b) - time(a),
    orders: (a, b) => b.orders - a.orders || time(b) - time(a),
    spent: (a, b) => b.spent - a.spent || time(b) - time(a),
    returns: (a, b) => b.returned - a.returned || (b.returnRate ?? 0) - (a.returnRate ?? 0) || time(b) - time(a),
  }
  return [...out].sort(by[sort])
}

/** Count per segment, for the filter chips. */
export function segmentCounts(rows: CustomerRow[]): Record<CustomerFilter, number> {
  const c: Record<CustomerFilter, number> = { all: rows.length, loyal: 0, new: 0, regular: 0, risky: 0, blocked: 0 }
  for (const r of rows) c[r.segment]++
  return c
}

/** « 12 min », « 2 h 05 », « 1 j 3 h » from minutes; null → null. */
export function fmtMinutes(m: number | null | undefined): string | null {
  if (m == null || !Number.isFinite(m)) return null
  const min = Math.max(0, Math.round(m))
  if (min < 60) return `${min} min`
  const h = Math.floor(min / 60), r = min % 60
  if (h < 24) return r ? `${h} h ${String(r).padStart(2, '0')}` : `${h} h`
  const d = Math.floor(h / 24), rh = h % 24
  return rh ? `${d} j ${rh} h` : `${d} j`
}

/** Change of the confirmation rate against the previous period, in points (one decimal), or null. */
export function rateChange(now: number | null, before: number | null): number | null {
  if (now == null || before == null) return null
  return Math.round((now - before) * 10) / 10
}
