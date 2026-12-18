'use client'
// Archive / delete orders with « Annuler » (undo) for 8 seconds: the actions with their toasts, the bulk bar of the
// orders list and the delete confirmation. Rules: lib/order-archive.ts; API: lib/order-archive-api.ts.
import { useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import { Archive, ArchiveRestore, Trash2, X, Loader2, CheckSquare } from 'lucide-react'
import { tx } from '@/lib/i18n'
import { DELETE_REASON, UNDO_MS, deleteBlocker, isArchived, type ArchivableOrder, type DeleteRefusal } from '@/lib/order-archive'
import { orderActions, OrderActionError } from '@/lib/order-archive-api'

/** Writes the new values on the local rows (the list or the detail page). */
export type ApplyPatch = (ids: string[], patch: Partial<ArchivableOrder>) => void

const errText = (e: unknown) => (e instanceof OrderActionError ? e.message : tx('Erreur réseau'))
const plural = (n: number, one: string, many: string) => (n === 1 ? tx(one) : tx(many, [n]))

function undoToast(message: string, undo: () => Promise<void>) {
  toast.success(message, {
    duration: UNDO_MS,
    action: {
      label: tx('Annuler'),
      onClick: () => {
        toast.promise(undo(), { loading: tx('Annulation…'), success: tx('Action annulée'), error: (e: unknown) => errText(e) })
      },
    },
  })
}

/** Archives (or unarchives) the orders; the undo puts back exactly the ones that changed. Returns false on error. */
export async function archiveWithUndo(ids: string[], archive: boolean, apply: ApplyPatch): Promise<boolean> {
  try {
    const { changed } = archive ? await orderActions.archive(ids) : await orderActions.unarchive(ids)
    if (!changed.length) { toast.info(archive ? tx('Déjà archivée(s)') : tx('Déjà désarchivée(s)')); return true }
    const at = new Date().toISOString()
    apply(changed, { archived_at: archive ? at : null })
    undoToast(
      archive ? plural(changed.length, 'Commande archivée', '{0} commandes archivées') : plural(changed.length, 'Commande désarchivée', '{0} commandes désarchivées'),
      async () => {
        const back = archive ? await orderActions.unarchive(changed) : await orderActions.archive(changed)
        apply(back.changed, { archived_at: archive ? null : at })
      },
    )
    return true
  } catch (e) {
    toast.error(errText(e))
    return false
  }
}

/** Soft-deletes the orders; refused ones are explained; the undo restores the deleted ones. Returns the deleted ids. */
export async function deleteWithUndo(ids: string[], apply: ApplyPatch): Promise<string[] | null> {
  try {
    const { deleted, refused } = await orderActions.remove(ids)
    if (deleted.length) {
      apply(deleted, { deleted_at: new Date().toISOString() })
      undoToast(plural(deleted.length, 'Commande supprimée', '{0} commandes supprimées'), async () => {
        const { restored } = await orderActions.restore(deleted)
        apply(restored, { deleted_at: null })
      })
    }
    if (refused.length) {
      const why = tx(DELETE_REASON[refused[0]!.reason as DeleteRefusal] ?? refused[0]!.message)
      toast.warning(refused.length === 1 ? tx('1 commande non supprimée : {0}', [why]) : tx('{0} commandes non supprimées : {1}', [refused.length, why]), { duration: 10_000 })
    }
    return deleted
  } catch (e) {
    toast.error(errText(e))
    return null
  }
}

const btn = (tone: 'default' | 'danger', disabled: boolean): React.CSSProperties => ({
  display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6, minHeight: 36, padding: '7px 12px', borderRadius: 9,
  border: `1px solid ${tone === 'danger' ? 'color-mix(in srgb, var(--destructive) 40%, transparent)' : 'var(--border)'}`,
  background: 'var(--card)', color: tone === 'danger' ? 'var(--destructive)' : 'var(--text)', fontSize: 13, fontWeight: 600,
  cursor: disabled ? 'not-allowed' : 'pointer', opacity: disabled ? 0.5 : 1, whiteSpace: 'nowrap',
})

/** Bar shown while orders are selected: count, Archiver / Désarchiver, Supprimer, select all, clear. */
export function BulkBar({ count, total, view, busy, deletableCount, deleteReason, onArchive, onDelete, onSelectAll, onClear, compact }: {
  count: number; total: number; view: 'active' | 'archived'; busy: 'archive' | 'delete' | null
  deletableCount: number; deleteReason: DeleteRefusal | null
  onArchive: () => void; onDelete: () => void; onSelectAll: () => void; onClear: () => void; compact: boolean
}) {
  const archiving = busy === 'archive', deleting = busy === 'delete'
  const noDelete = deletableCount === 0
  return (
    <div role="region" aria-label={tx('Actions sur la sélection')} style={{
      position: 'sticky', top: 0, zIndex: 5, marginBottom: 12, padding: compact ? 10 : '10px 14px', borderRadius: 12,
      background: 'color-mix(in srgb, var(--brand) 8%, var(--card))', border: '1px solid color-mix(in srgb, var(--brand) 35%, transparent)',
      boxShadow: '0 4px 14px rgba(0,0,0,0.06)',
    }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        <span aria-live="polite" style={{ fontSize: 13, fontWeight: 700, color: 'var(--text)', marginInlineEnd: 4 }}>
          {count === 1 ? tx('1 commande sélectionnée') : tx('{0} commandes sélectionnées', [count])}
        </span>
        {count < total && (
          <button type="button" onClick={onSelectAll} disabled={!!busy} style={{ ...btn('default', !!busy), border: 'none', background: 'none', color: 'var(--brand)', padding: '7px 6px' }}>
            <CheckSquare size={14} /> {tx('Tout sélectionner ({0})', [total])}
          </button>
        )}
        <div style={{ flex: 1 }} />
        <button type="button" onClick={onArchive} disabled={!!busy} aria-busy={archiving} style={btn('default', !!busy)}>
          {archiving ? <Loader2 size={14} className="animate-spin" /> : view === 'archived' ? <ArchiveRestore size={14} /> : <Archive size={14} />}
          {archiving ? (view === 'archived' ? tx('Désarchivage…') : tx('Archivage…')) : view === 'archived' ? tx('Désarchiver') : tx('Archiver')}
        </button>
        <button type="button" onClick={onDelete} disabled={!!busy || noDelete} aria-busy={deleting}
          aria-describedby={noDelete && deleteReason ? 'bulk-delete-reason' : undefined}
          title={noDelete && deleteReason ? tx(DELETE_REASON[deleteReason]) : undefined} style={btn('danger', !!busy || noDelete)}>
          {deleting ? <Loader2 size={14} className="animate-spin" /> : <Trash2 size={14} />}
          {deleting ? tx('Suppression…') : tx('Supprimer')}
        </button>
        <button type="button" onClick={onClear} disabled={!!busy} aria-label={tx('Désélectionner')} title={tx('Désélectionner')}
          style={{ ...btn('default', !!busy), padding: 7, minWidth: 36 }}><X size={15} /></button>
      </div>
      {noDelete && deleteReason && (
        <div id="bulk-delete-reason" style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 6 }}>{tx(DELETE_REASON[deleteReason])}</div>
      )}
    </div>
  )
}

/** « Supprimer N commandes ? » — focus starts on « Garder » (the safe answer), Escape closes, Tab stays inside. */
export function ConfirmDeleteDialog({ count, keptCount, keptReason, busy, onConfirm, onClose }: {
  count: number; keptCount: number; keptReason: DeleteRefusal | null; busy: boolean; onConfirm: () => void; onClose: () => void
}) {
  const cancelRef = useRef<HTMLButtonElement>(null)
  const boxRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null
    cancelRef.current?.focus()
    return () => { opener?.focus?.() }
  }, [])
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) { e.preventDefault(); onClose() }
      if (e.key === 'Tab' && boxRef.current) {
        const f = [...boxRef.current.querySelectorAll<HTMLElement>('button:not([disabled])')]
        if (!f.length) return
        const first = f[0]!, last = f[f.length - 1]!
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus() }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus() }
      }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [busy, onClose])

  return (
    <div onClick={() => { if (!busy) onClose() }}
      style={{ position: 'fixed', inset: 0, zIndex: 60, background: 'rgba(0,0,0,0.45)', display: 'grid', placeItems: 'center', padding: 16 }}>
      <div ref={boxRef} role="alertdialog" aria-modal="true" aria-labelledby="del-title" aria-describedby="del-desc" onClick={(e) => e.stopPropagation()}
        style={{ width: '100%', maxWidth: 420, background: 'var(--card)', borderRadius: 16, border: '1px solid var(--border)', padding: 20, textAlign: 'start' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 10 }}>
          <span style={{ display: 'grid', placeItems: 'center', width: 34, height: 34, borderRadius: 10, background: 'color-mix(in srgb, var(--destructive) 12%, transparent)', color: 'var(--destructive)' }}><Trash2 size={17} /></span>
          <div id="del-title" style={{ fontSize: 16, fontWeight: 700, color: 'var(--text)' }}>
            {count === 1 ? tx('Supprimer cette commande ?') : tx('Supprimer {0} commandes ?', [count])}
          </div>
        </div>
        <div id="del-desc" style={{ fontSize: 13, color: 'var(--text-muted)', lineHeight: 1.5 }}>
          {tx('Elles disparaissent de vos commandes, de la recherche et de vos statistiques. Rien n’est facturé ni remboursé. Vous pourrez annuler pendant 8 secondes.')}
        </div>
        {keptCount > 0 && (
          <div style={{ marginTop: 10, fontSize: 12.5, padding: 10, borderRadius: 10, background: 'var(--bg)', border: '1px solid var(--border)', color: 'var(--text)' }}>
            <b>{keptCount === 1 ? tx('1 commande sélectionnée reste :') : tx('{0} commandes sélectionnées restent :', [keptCount])}</b>{' '}
            {keptReason ? tx(DELETE_REASON[keptReason]) : null}
          </div>
        )}
        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 16, flexWrap: 'wrap' }}>
          <button ref={cancelRef} type="button" onClick={onClose} disabled={busy} style={{ ...btn('default', busy), minHeight: 40, padding: '0 16px' }}>{tx('Garder')}</button>
          <button type="button" onClick={onConfirm} disabled={busy} aria-busy={busy} style={{
            ...btn('danger', busy), minHeight: 40, padding: '0 16px', background: 'var(--destructive)', color: '#fff', border: 'none',
          }}>
            {busy ? <Loader2 size={15} className="animate-spin" /> : <Trash2 size={15} />}
            {busy ? tx('Suppression…') : count === 1 ? tx('Supprimer') : tx('Supprimer {0}', [count])}
          </button>
        </div>
      </div>
    </div>
  )
}

/** Order detail: « Archiver » / « Désarchiver » and « Supprimer » (disabled with its reason when not allowed). */
export function OrderArchivePanel({ order, apply, onDeleted }: { order: ArchivableOrder; apply: ApplyPatch; onDeleted: () => void }) {
  const [busy, setBusy] = useState<'archive' | 'delete' | null>(null)
  const [confirm, setConfirm] = useState(false)
  const archived = isArchived(order)
  const blocker = deleteBlocker(order)
  async function archive() {
    setBusy('archive')
    await archiveWithUndo([order.id], !archived, apply)
    setBusy(null)
  }
  async function remove() {
    setBusy('delete')
    const done = await deleteWithUndo([order.id], apply)
    setBusy(null)
    if (done?.length) { setConfirm(false); onDeleted() }
  }
  return (
    <div style={{ marginTop: 16, paddingTop: 14, borderTop: '1px solid var(--border)' }}>
      {archived && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12.5, color: 'var(--text-muted)', marginBottom: 10 }}>
          <Archive size={14} /> {tx('Archivée : rangée dans « Archivées », elle compte toujours dans vos statistiques et Sellio continue de la suivre.')}
        </div>
      )}
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <button type="button" onClick={archive} disabled={!!busy} aria-busy={busy === 'archive'} style={btn('default', !!busy)}>
          {busy === 'archive' ? <Loader2 size={14} className="animate-spin" /> : archived ? <ArchiveRestore size={14} /> : <Archive size={14} />}
          {busy === 'archive' ? (archived ? tx('Désarchivage…') : tx('Archivage…')) : archived ? tx('Désarchiver') : tx('Archiver')}
        </button>
        <button type="button" onClick={() => setConfirm(true)} disabled={!!busy || !!blocker} aria-busy={busy === 'delete'}
          aria-describedby={blocker ? 'order-delete-reason' : undefined} style={btn('danger', !!busy || !!blocker)}>
          {busy === 'delete' ? <Loader2 size={14} className="animate-spin" /> : <Trash2 size={14} />}
          {busy === 'delete' ? tx('Suppression…') : tx('Supprimer')}
        </button>
      </div>
      {blocker && <div id="order-delete-reason" style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 6 }}>{tx(DELETE_REASON[blocker])}</div>}
      {confirm && !blocker && (
        <ConfirmDeleteDialog count={1} keptCount={0} keptReason={null} busy={busy === 'delete'} onConfirm={remove} onClose={() => setConfirm(false)} />
      )}
    </div>
  )
}
