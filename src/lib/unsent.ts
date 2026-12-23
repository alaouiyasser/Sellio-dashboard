// « Commandes confirmées non envoyées »: why they have not left for the carrier, as the API's
// GET ship-pending says it (reason, mode, oldestReadyAt). Pure (no runtime import): tested by
// tests/unsent.test.mjs. Texts are in components/orders/ShipAllBar.tsx and the orders page.

export type UnsentReason = 'no_carrier' | 'ship_error' | 'manual' | 'scheduled' | 'auto'

export interface ShipPending {
  ready: number
  errored: number
  /** Added with the reason (older API: absent → the bar shows the counter only, as before). */
  oldestReadyAt?: string | null
  mode?: 'auto' | 'scheduled' | 'manual'
  scheduleTime?: string | null
  carriers?: number
  reason?: UnsentReason | null
}

export interface UnsentExplain {
  reason: UnsentReason
  /** Whole days the oldest one has waited since its confirmation. */
  days: number
  /** danger: cannot leave as things are; warning: the merchant has to act; info: it will leave by itself. */
  tone: 'danger' | 'warning' | 'info'
  scheduleTime: string | null
}

const DAY = 24 * 60 * 60 * 1000
/** In auto mode a parcel is created within minutes: past this, the merchant should look. */
const AUTO_LATE_MS = 2 * 60 * 60 * 1000

export function unsentExplain(p: ShipPending | null | undefined, now = Date.now()): UnsentExplain | null {
  if (!p || !p.ready || !p.reason) return null
  const t = p.oldestReadyAt ? Date.parse(p.oldestReadyAt) : NaN
  const waited = Number.isFinite(t) ? Math.max(0, now - t) : 0
  const days = Math.floor(waited / DAY)
  const scheduleTime = p.scheduleTime ?? null
  switch (p.reason) {
    case 'no_carrier': return { reason: 'no_carrier', days, tone: 'danger', scheduleTime }
    case 'ship_error': return { reason: 'ship_error', days, tone: 'danger', scheduleTime }
    case 'manual': return { reason: 'manual', days, tone: waited >= DAY ? 'warning' : 'info', scheduleTime }
    case 'scheduled': return { reason: 'scheduled', days, tone: waited >= 2 * DAY ? 'warning' : 'info', scheduleTime }
    case 'auto': return waited >= AUTO_LATE_MS ? { reason: 'auto', days, tone: 'warning', scheduleTime } : null
    default: return null
  }
}

/** Same strings as the API (ship.service.ts): kept here so this file stays pure. */
const SHIP_ERROR_PREFIX = 'Erreur envoi'
const CODE_PENDING = 'Envoyé au transporteur — code en attente'

/**
 * A confirmed order still waiting for its parcel (not refused by the carrier: those have their own
 * « non envoyée au transporteur » banner). Same rule as the API's confirmedUnshipped, test order aside.
 */
export function waitingToShip(o: { status?: string | null; delivery_tracking_code?: string | null; delivery_status?: string | null; source?: string | null }): boolean {
  if (o.status !== 'confirmed' || o.delivery_tracking_code || o.source === 'test') return false
  const s = String(o.delivery_status ?? '')
  return !s.startsWith(SHIP_ERROR_PREFIX) && s !== CODE_PENDING
}
