// Returns page: types of /api/returns (sellio/apps/api/src/modules/returns/returns.service.ts), labels (French keys,
// translated with tx() by the page) and the scan code rule mirrored from sellio/apps/api/src/modules/returns/returns.ts.
// No imports: tested with `node --test` (tests/returns.test.mjs).

export type ReturnState = 'pending' | 'received' | 'lost' | 'archived'
export const RETURN_STATES: readonly ReturnState[] = ['pending', 'received', 'lost', 'archived']

export interface ReturnItemLine { name: string; variant: string | null; qty: number }
export interface ReturnRow {
  id: string; ref: string; source: string | null; state: ReturnState
  customerName: string | null; customerPhone: string | null; city: string | null
  total: number; items: ReturnItemLine[]
  carrier: string | null; trackingCode: string | null
  returnedAt: string | null; days: number | null; late: boolean; reason: string | null
  /** Pieces « Colis reçu » puts back in stock (Sellio store orders only); null = stock not followed. */
  restock: number | null
  closedAt: string | null; note: string | null
}
export interface ReturnsPage {
  /** false until the returns SQL runs: the list shows, closing a return is not possible yet. */
  ready: boolean
  state: ReturnState | 'all'
  lateDays: number
  counts: Record<ReturnState, number>
  pending: { count: number; late: number; value: number; pieces: number }
  carriers: Array<{ name: string; count: number }>
  truncated: boolean; total: number; limit: number
  items: ReturnRow[]
}
export interface CloseResult { id: string; state: 'received' | 'lost'; restored: number; unchanged: boolean }
export interface ScanResult { already: boolean; order: ReturnRow; restored: number }

export const NOTE_MAX = 200

export const STATE_LABEL: Record<ReturnState, string> = {
  pending: 'En route', received: 'Reçus', lost: 'Perdus / endommagés', archived: 'Archivés',
}
/** One return's state, as a badge. */
export const STATE_BADGE: Record<ReturnState, string> = {
  pending: 'En route', received: 'Reçu', lost: 'Perdu / endommagé', archived: 'Archivé',
}
export const STATE_TONE: Record<ReturnState, string> = {
  pending: 'var(--warning)', received: 'var(--success)', lost: 'var(--destructive)', archived: 'var(--text-muted)',
}
export const EMPTY_TEXT: Record<ReturnState | 'all', string> = {
  pending: 'Aucun colis en route vers vous. Les commandes que le transporteur marque « retourné » apparaissent ici.',
  received: 'Aucun retour marqué reçu pour le moment.',
  lost: 'Aucun retour perdu ou endommagé.',
  archived: 'Aucun retour archivé.',
  all: 'Aucun retour pour le moment.',
}

const CARRIER_NAME: Record<string, string> = {
  ozon: 'Ozon Express', sendit: 'Sendit', ameex: 'Ameex', coliix: 'Coliix', elite: 'Elite Delivery',
  yalidine: 'Yalidine', maystro: 'Maystro', guepex: 'Guepex', amana: 'Amana', aramex: 'Aramex', cathedis: 'Cathedis',
}
/** Name of a carrier id as merchants know it ("ozon" → "Ozon Express"). */
export function carrierName(id: string | null | undefined): string {
  const k = String(id ?? '').trim()
  if (!k) return ''
  return CARRIER_NAME[k.toLowerCase()] ?? k.charAt(0).toUpperCase() + k.slice(1)
}

/** A scanned or typed code, compared without spaces, dashes or case (same rule as the API). null = unusable. */
export function normalizeCode(raw: unknown): string | null {
  if (typeof raw !== 'string' && typeof raw !== 'number') return null
  const s = String(raw).toUpperCase().replace(/[^A-Z0-9]/g, '')
  return s.length >= 4 && s.length <= 64 ? s : null
}

/** Total pieces of the order (for « 3 articles »). */
export const pieces = (items: ReturnItemLine[]) => items.reduce((s, i) => s + (Number(i.qty) || 0), 0)

/** Counts and value after one return leaves « en route » (the page updates at once, the API is then re-read). */
export function afterClose(page: ReturnsPage, id: string, to: 'received' | 'lost', at = new Date().toISOString(), note: string | null = null): ReturnsPage {
  const row = page.items.find((r) => r.id === id)
  if (!row || row.state === to) return page
  const counts = { ...page.counts, [row.state]: Math.max(0, page.counts[row.state] - 1), [to]: page.counts[to] + 1 }
  const pending = row.state !== 'pending' ? page.pending : {
    count: Math.max(0, page.pending.count - 1),
    late: Math.max(0, page.pending.late - (row.late ? 1 : 0)),
    value: Math.max(0, Math.round((page.pending.value - row.total) * 100) / 100),
    pieces: Math.max(0, page.pending.pieces - (row.restock ?? 0)),
  }
  const updated: ReturnRow = { ...row, state: to, late: false, closedAt: at, note: to === 'lost' ? note : row.note, restock: to === 'received' ? null : row.restock }
  // A row that no longer fits the tab leaves the list.
  const items = page.state === 'all' || page.state === to ? page.items.map((r) => (r.id === id ? updated : r)) : page.items.filter((r) => r.id !== id)
  return { ...page, counts, pending, items, total: page.total - (items.length < page.items.length ? 1 : 0) }
}

/** Whether this browser can read barcodes with the camera (Chrome on Android, Edge; not Safari / iPhone yet). */
export function cameraScanSupported(w: unknown = typeof window === 'undefined' ? undefined : window): boolean {
  const win = w as { BarcodeDetector?: unknown; navigator?: { mediaDevices?: { getUserMedia?: unknown } } } | undefined
  return !!win && typeof win.BarcodeDetector === 'function' && typeof win.navigator?.mediaDevices?.getUserMedia === 'function'
}
/** Label barcode formats the camera looks for (carrier labels: Code 128 mostly, sometimes QR). */
export const SCAN_FORMATS = ['code_128', 'code_39', 'code_93', 'ean_13', 'ean_8', 'itf', 'qr_code', 'data_matrix', 'codabar']
