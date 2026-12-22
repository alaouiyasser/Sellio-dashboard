// Sellio Team without network (founder, week 2): the phone keeps the last list and the order sheets it opened, and a
// decision taken offline waits on the phone (« outbox ») and goes out by itself when the network is back.
// Pure helpers are tested in tests/confirm-offline.test.mjs; storage is the phone's localStorage, cleared at logout.
import type { OrderDetail, QueueData } from './confirm'

export const KEYS = { queue: 'sellio-team-queue', orders: 'sellio-team-orders', outbox: 'sellio-team-outbox' } as const
/** Order sheets kept for offline: the last 40, two days at most. */
export const SHEETS_MAX = 40
export const SHEET_TTL_MS = 2 * 86_400_000
/** A decision that could not go out after this many tries (network back each time) is shown as failed. */
export const OUTBOX_MAX_TRIES = 8

export interface OutboxItem { key: string; orderId: string; name: string; body: Record<string, unknown>; at: number; tries: number }
type Sheets = Record<string, { d: OrderDetail; at: number }>

/** No network, as opposed to an answer of the API (which says no for a reason). */
export function isOffline(e: unknown, online = typeof navigator === 'undefined' ? true : navigator.onLine): boolean {
  if (!online) return true
  return e instanceof TypeError   // fetch() failed: no connection, DNS, cut off
}

/** One decision per order in the outbox: a new one for the same order replaces the old one. */
export function addToOutbox(list: OutboxItem[], item: OutboxItem): OutboxItem[] {
  return [...list.filter((i) => i.orderId !== item.orderId), item]
}

/** Keeps the newest sheets within the limits. */
export function pruneSheets(s: Sheets, now = Date.now()): Sheets {
  const kept = Object.entries(s).filter(([, v]) => v && now - v.at < SHEET_TTL_MS).sort((a, b) => b[1].at - a[1].at).slice(0, SHEETS_MAX)
  return Object.fromEntries(kept)
}

/** « 14:32 » for the offline banner. */
export const clock = (t: number) => new Date(t).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })

// ─── storage (never throws: a full or blocked storage just keeps nothing) ─────────────────────────────────────────
function read<T>(k: string, fallback: T): T {
  try { const v = localStorage.getItem(k); return v ? (JSON.parse(v) as T) : fallback } catch { return fallback }
}
function write(k: string, v: unknown) { try { localStorage.setItem(k, JSON.stringify(v)) } catch { /* full */ } }

export const offlineStore = {
  saveQueue: (d: QueueData) => write(KEYS.queue, { d, at: Date.now() }),
  queue: (): { d: QueueData; at: number } | null => read(KEYS.queue, null),
  saveSheet: (d: OrderDetail) => write(KEYS.orders, pruneSheets({ ...read<Sheets>(KEYS.orders, {}), [d.id]: { d, at: Date.now() } })),
  sheet: (id: string): { d: OrderDetail; at: number } | null => read<Sheets>(KEYS.orders, {})[id] ?? null,
  hasSheet: (id: string) => !!read<Sheets>(KEYS.orders, {})[id],
  outbox: (): OutboxItem[] => read<OutboxItem[]>(KEYS.outbox, []),
  setOutbox: (l: OutboxItem[]) => write(KEYS.outbox, l),
  /** Logout: nothing of the shop stays on the phone. */
  clear: () => { try { for (const k of Object.values(KEYS)) localStorage.removeItem(k) } catch { /* */ } },
}
