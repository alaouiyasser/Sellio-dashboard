// Archive / delete orders (with undo): rules mirrored from sellio/apps/api/src/modules/orders/order-archive.ts and
// list helpers. French texts are keys translated with tx() by the components. No imports: tested with
// `node --test` (tests/order-archive.test.mjs).
//
// Archive = a view: the order leaves the default list, shows under « Archivées », still counts everywhere.
// Delete = soft delete, only for a test order or a cancelled / blocked one that never had a parcel at a carrier.
// Until docs/sql/2026-12-18-orders-archive.sql runs, the rows have no archived_at / deleted_at: the actions stay
// hidden and the list reads exactly as before.

export interface ArchivableOrder {
  id: string
  status?: string | null
  source?: string | null
  delivery_tracking_code?: string | null
  tracking_ref?: string | null
  handed_over_at?: string | null
  archived_at?: string | null
  deleted_at?: string | null
}

export const DELETABLE_STATUSES = ['canceled', 'cancelled', 'blocked'] as const
export const UNDO_MS = 8000
/** Same limit as the API (per request). */
export const MAX_BULK = 500

export type DeleteRefusal = 'carrier' | 'money' | 'in_progress' | 'not_found' | 'changed'

/** Why an order cannot be deleted (French key, translated by the page). */
export const DELETE_REASON: Record<DeleteRefusal, string> = {
  carrier: 'Un colis a été créé chez le transporteur : la commande garde son suivi et son argent. Archivez-la plutôt.',
  money: 'Commande livrée ou retournée : elle compte dans vos encaissements, retours et factures. Archivez-la plutôt.',
  in_progress: 'Commande en cours (confirmation WhatsApp, expédition ou livraison) : seules les commandes annulées, bloquées ou de test se suppriment. Archivez-la plutôt.',
  not_found: 'Commande introuvable.',
  changed: 'La commande vient de changer : rechargez la page et réessayez.',
}

const has = (v: unknown) => v !== null && v !== undefined && String(v).trim() !== ''

/** Same rule as the API: null when the order can be deleted. */
export function deleteBlocker(o: ArchivableOrder): DeleteRefusal | null {
  if (has(o.delivery_tracking_code) || has(o.tracking_ref) || has(o.handed_over_at)) return 'carrier'
  if (o.source === 'test') return null
  const s = String(o.status ?? '')
  if ((DELETABLE_STATUSES as readonly string[]).includes(s)) return null
  if (s === 'delivered' || s === 'returned') return 'money'
  return 'in_progress'
}

export const isDeleted = (o: ArchivableOrder) => has(o.deleted_at)
export const isArchived = (o: ArchivableOrder) => has(o.archived_at)

/** The SQL ran: rows read with select('*') carry both columns (null or a date). */
export const archiveReady = (o: object | null | undefined): boolean => !!o && 'archived_at' in o && 'deleted_at' in o

export type OrdersView = 'active' | 'archived'

/** The orders of a view: never the deleted ones; archived ones only under « Archivées ». */
export function ordersOfView<T extends ArchivableOrder>(rows: T[], view: OrdersView): T[] {
  return rows.filter((o) => !isDeleted(o) && (view === 'archived' ? isArchived(o) : !isArchived(o)))
}

/** Selected orders split into those that can be deleted and those that stay (with the first reason found). */
export function splitDeletable<T extends ArchivableOrder>(rows: T[]): { deletable: T[]; kept: T[]; reason: DeleteRefusal | null } {
  const deletable: T[] = []
  const kept: T[] = []
  let reason: DeleteRefusal | null = null
  for (const o of rows) {
    const why = deleteBlocker(o)
    if (why) { kept.push(o); reason ??= why } else deletable.push(o)
  }
  return { deletable, kept, reason }
}

/** Local copy of the rows after an action (the realtime refresh brings the same values a moment later). */
export function patchRows<T extends ArchivableOrder>(rows: T[], ids: readonly string[], patch: Partial<ArchivableOrder>): T[] {
  if (!ids.length) return rows
  const set = new Set(ids)
  return rows.map((o) => (set.has(o.id) ? { ...o, ...patch } : o))
}

/** Selection kept only for ids still in the list (after a refresh, an action or a filter change). */
export function keepSelected(selected: ReadonlySet<string>, rows: readonly ArchivableOrder[]): Set<string> {
  const ids = new Set(rows.map((o) => o.id))
  return new Set([...selected].filter((id) => ids.has(id)))
}

/** « Tout sélectionner » box of a page: 'all', 'some' or 'none' of the given ids selected. */
export function pageSelection(selected: ReadonlySet<string>, ids: readonly string[]): 'all' | 'some' | 'none' {
  const n = ids.filter((id) => selected.has(id)).length
  return n === 0 ? 'none' : n === ids.length ? 'all' : 'some'
}
