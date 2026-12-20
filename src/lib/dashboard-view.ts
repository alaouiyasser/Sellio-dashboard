// Tableau de bord: what needs the merchant now, and the four figures of the period with their change.
// Pure, no runtime imports (tested by tests/dashboard-view.test.mjs). Status lists match lib/order-view.ts.

export interface DashOrder {
  status: string
  confirmed_at?: string | null
  total_price?: number | string | null
  delivery_tracking_code?: string | null
  carrier_code_pending?: boolean | null
  out_for_delivery_at?: string | null
}

const TO_CALL = ['awaiting_manual_confirm', 'unreachable', 'postponed', 'awaiting_ai_balance']
const SHIPPING = ['in_delivery', 'awaiting_delivery_check', 'needs_merchant_confirm', 'delivery_issue', 'delivery_unconfirmed']
const CANCELLED = ['canceled', 'cancelled']
/** Statuses an open-orders query must read to fill « À faire maintenant ». */
export const TODO_STATUSES = [...TO_CALL, 'awaiting_merchant_change', 'confirmed', 'needs_merchant_confirm', 'in_delivery'] as const
export const LATE_DAYS = 5

export type TodoKey = 'toCall' | 'changes' | 'toShip' | 'toSettle' | 'late'
/** French source texts (tx() at render) and where each one opens the orders list. */
export const TODO: Record<TodoKey, { label: string; hint: string; href: string; tone: 'warning' | 'danger' | 'brand' }> = {
  toCall: { label: 'À appeler', hint: 'Commandes à confirmer par téléphone', href: '/orders?group=to_call', tone: 'warning' },
  changes: { label: 'Modifications à valider', hint: 'Le client a demandé un changement', href: '/orders?group=pending', tone: 'warning' },
  toShip: { label: 'À envoyer', hint: 'Confirmées, pas encore chez le transporteur', href: '/orders?group=confirmed', tone: 'brand' },
  toSettle: { label: 'Livraisons à valider', hint: 'Le client n’a pas dit s’il a reçu sa commande', href: '/orders?group=shipping', tone: 'warning' },
  late: { label: 'Colis en retard', hint: 'Chez le livreur depuis plus de 5 jours', href: '/orders?group=shipping', tone: 'danger' },
}
export const TODO_ORDER: TodoKey[] = ['toCall', 'changes', 'toShip', 'toSettle', 'late']

export function todoCounts(open: DashOrder[], now = new Date()): Record<TodoKey, number> {
  const c: Record<TodoKey, number> = { toCall: 0, changes: 0, toShip: 0, toSettle: 0, late: 0 }
  const lateBefore = now.getTime() - LATE_DAYS * 86_400_000
  for (const o of open) {
    if (TO_CALL.includes(o.status)) c.toCall++
    else if (o.status === 'awaiting_merchant_change') c.changes++
    else if (o.status === 'confirmed' && !o.delivery_tracking_code && !o.carrier_code_pending) c.toShip++
    else if (o.status === 'needs_merchant_confirm') c.toSettle++
    else if (o.status === 'in_delivery' && o.out_for_delivery_at && Date.parse(o.out_for_delivery_at) < lateBefore) c.late++
  }
  return c
}

const isConfirmed = (o: DashOrder) => !!o.confirmed_at || ['confirmed', ...SHIPPING, 'delivered', 'returned'].includes(o.status)
const pct = (a: number, b: number) => (b > 0 ? Math.round((a / b) * 1000) / 10 : null)

export interface Kpis {
  total: number; confirmed: number; cancelled: number; delivered: number; returned: number; revenue: number
  /** confirmed / received. */
  confirmRate: number | null
  /** delivered / (delivered + returned): parcels that reached an end, not those still on the road. */
  deliveryRate: number | null
}

export function kpisOf(orders: DashOrder[]): Kpis {
  let confirmed = 0, cancelled = 0, delivered = 0, returned = 0, revenue = 0
  for (const o of orders) {
    if (isConfirmed(o)) confirmed++
    if (CANCELLED.includes(o.status)) cancelled++
    if (o.status === 'delivered') { delivered++; revenue += Number(o.total_price) || 0 }
    if (o.status === 'returned') returned++
  }
  return {
    total: orders.length, confirmed, cancelled, delivered, returned, revenue: Math.round(revenue * 100) / 100,
    confirmRate: pct(confirmed, orders.length), deliveryRate: pct(delivered, delivered + returned),
  }
}

/** Change against the previous period: % for amounts (null when there was nothing before), points for rates. */
export function changeOf(now: number | null, before: number | null, kind: 'amount' | 'rate'): number | null {
  if (now == null || before == null) return null
  if (kind === 'rate') return Math.round((now - before) * 10) / 10
  if (before === 0) return null
  return Math.round(((now - before) / before) * 1000) / 10
}

/** The period of the same length just before (for the comparison). */
export const previousPeriod = (p: { from: Date; to: Date }) => ({ from: new Date(p.from.getTime() - (p.to.getTime() - p.from.getTime())), to: new Date(p.from) })
