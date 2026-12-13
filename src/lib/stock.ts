// Stock page (Sellio store variants): types of /api/store/stock*, labels (French keys, translated with tx()
// by the page), adjustment rules mirrored from sellio/apps/api/src/modules/store-builder/stock.ts.
// No imports: tested with `node --test` (tests/stock.test.mjs).

export type StockLevel = 'ok' | 'low' | 'out'
export interface InventoryItem {
  variantId: string; productId: string; productName: string; productStatus: string; image: string | null
  variant: string | null; sku: string | null; price: number; stock: number; level: StockLevel
}
export interface Inventory {
  threshold: number | null
  /** false until the stock SQL runs: no history yet (adjustments still work). */
  historyReady: boolean
  summary: { variants: number; out: number; low: number; units: number; value: number }
  items: InventoryItem[]
}
export type MovementReason =
  | 'created' | 'edit' | 'order_confirmed' | 'order_canceled' | 'order_returned'
  | 'adjust_restock' | 'adjust_loss' | 'adjust_count' | 'adjust_other'
export interface Movement {
  id: number; variantId: string; productId: string; productName: string | null; variant: string | null
  delta: number; stockAfter: number; reason: MovementReason; note: string | null
  orderId: string | null; orderRef: string | null; createdAt: string
}
export interface MovementsPage { ready: boolean; movements: Movement[]; next: number | null }

export type AdjustMode = 'add' | 'remove' | 'set'
export type AdjustReason = 'restock' | 'loss' | 'count' | 'other'
export const ADJUST_MODES: readonly AdjustMode[] = ['add', 'remove', 'set']
export const ADJUST_REASONS: readonly AdjustReason[] = ['restock', 'loss', 'count', 'other']
export const DEFAULT_REASON: Record<AdjustMode, AdjustReason> = { add: 'restock', remove: 'loss', set: 'count' }
export const STOCK_MAX = 1_000_000
export const THRESHOLD_MAX = 10_000
export const NOTE_MAX = 200
export const DEFAULT_THRESHOLD = 3

/** French labels (keys of messages/ui/*.json). */
export const MODE_LABEL: Record<AdjustMode, string> = { add: 'Ajouter', remove: 'Retirer', set: 'Corriger' }
export const MODE_HINT: Record<AdjustMode, string> = {
  add: 'Marchandise reçue : la quantité s’ajoute au stock.',
  remove: 'Pièces perdues, cassées ou offertes : la quantité est retirée.',
  set: 'Vous avez compté le stock : il prend exactement ce nombre.',
}
export const ADJUST_REASON_LABEL: Record<AdjustReason, string> = {
  restock: 'Réassort', loss: 'Perte ou casse', count: 'Inventaire', other: 'Autre',
}
export const REASON_LABEL: Record<MovementReason, string> = {
  created: 'Variante créée',
  edit: 'Modifié sur la fiche produit',
  order_confirmed: 'Commande confirmée',
  order_canceled: 'Commande annulée',
  order_returned: 'Commande retournée',
  adjust_restock: 'Réassort',
  adjust_loss: 'Perte ou casse',
  adjust_count: 'Inventaire',
  adjust_other: 'Autre ajustement',
}
export const QTY_LABEL: Record<AdjustMode, string> = { add: 'Quantité reçue', remove: 'Quantité à retirer', set: 'Stock compté' }
export const ADJUST_ERROR: Record<'empty' | 'invalid' | 'zero' | 'too_much' | 'max' | 'same', string> = {
  empty: 'Entrez une quantité.',
  invalid: 'Entrez un nombre entier.',
  zero: 'La quantité doit être d’au moins 1.',
  too_much: 'Vous ne pouvez pas retirer plus que le stock actuel.',
  max: 'Le stock ne peut pas dépasser 1 000 000.',
  same: 'Le stock est déjà à ce nombre.',
}
export const LEVEL_LABEL: Record<StockLevel, string> = { ok: 'En stock', low: 'Stock faible', out: 'Rupture' }
export const LEVEL_TONE: Record<StockLevel, 'success' | 'warning' | 'destructive'> = { ok: 'success', low: 'warning', out: 'destructive' }

/** Same rule as the API: 0 = out, ≤ threshold = low, no threshold = never low. */
export function stockLevel(stock: number, threshold: number | null): StockLevel {
  if (stock <= 0) return 'out'
  if (threshold !== null && stock <= threshold) return 'low'
  return 'ok'
}

/** Whole number typed in a field, or null (empty, decimals, letters, negative…). */
export function parseQty(s: string): number | null {
  const t = s.trim()
  if (!/^\d{1,7}$/.test(t)) return null
  return Number(t)
}

export type AdjustCheck =
  | { ok: true; next: number; delta: number }
  | { ok: false; error: 'empty' | 'invalid' | 'zero' | 'too_much' | 'max' | 'same' }

/** What the dialog shows before saving: the new stock, or why it cannot be saved. */
export function checkAdjust(mode: AdjustMode, qtyText: string, current: number): AdjustCheck {
  if (!qtyText.trim()) return { ok: false, error: 'empty' }
  const q = parseQty(qtyText)
  if (q === null) return { ok: false, error: 'invalid' }
  if (q > STOCK_MAX) return { ok: false, error: 'max' }
  if (mode !== 'set' && q === 0) return { ok: false, error: 'zero' }
  const next = mode === 'add' ? current + q : mode === 'remove' ? current - q : q
  if (next < 0) return { ok: false, error: 'too_much' }
  if (next > STOCK_MAX) return { ok: false, error: 'max' }
  if (next === current) return { ok: false, error: 'same' }
  return { ok: true, next, delta: next - current }
}

/** Search on product, variant and SKU (accents and case ignored). */
export function matchesSearch(i: Pick<InventoryItem, 'productName' | 'variant' | 'sku'>, q: string): boolean {
  const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
  const n = norm(q.trim())
  if (!n) return true
  return norm([i.productName, i.variant ?? '', i.sku ?? ''].join(' ')).includes(n)
}

/** "+5", "-3" (always signed, so the history reads at a glance). */
export const signed = (n: number) => (n > 0 ? `+${n}` : String(n))

/** Variants whose stock the save changed (an order confirmed or cancelled while the product page was open). */
export function stockDrift(typed: Array<{ key: string; stock: number }>, saved: Array<{ key: string; stock: number }>) {
  const s = new Map(saved.map((v) => [v.key, v.stock]))
  return typed.filter((t) => s.has(t.key) && s.get(t.key) !== t.stock).map((t) => ({ key: t.key, typed: t.stock, saved: s.get(t.key)! }))
}
