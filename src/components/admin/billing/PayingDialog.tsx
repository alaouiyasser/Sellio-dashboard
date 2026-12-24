'use client'
// « Ce marchand est-il payant ? » after a validated payment (and from the merchant's page): Payant sends ONE Purchase
// on Sellio's Meta pixel from his browser, Compte de test keeps him out of Meta and of the figures, Plus tard decides nothing.
import { useEffect, useId, useRef, useState } from 'react'
import { BadgeCheck, FlaskConical, Loader2, X } from 'lucide-react'
import { toast } from 'sonner'
import { btn, dateFr, inputStyle, mad } from '@/components/admin/ui'
import { adminBillingApi } from '@/lib/admin-billing-api'
import { PAYMENT_LABEL, parseAmount, type PayingState } from '@/lib/paying'

export default function PayingDialog({ tenantId, name, state, onClose, onDone }: {
  tenantId: string; name: string; state: PayingState; onClose: () => void; onDone: (s: PayingState) => void
}) {
  const [amount, setAmount] = useState('')
  const [busy, setBusy] = useState<'pay' | 'test' | null>(null)
  const [error, setError] = useState<string | null>(null)
  const box = useRef<HTMLDivElement>(null)
  const titleId = useId(), bodyId = useId()
  const pay = state.payment
  // Already sent once (« Payant » put back): nothing leaves again, no amount to give.
  const already = !!state.record && state.record.status !== 'waiting'

  useEffect(() => {
    // Without an amount to type it opens on « Plus tard »: a second Enter after « Valider » never sends a Purchase.
    const opener = document.activeElement as HTMLElement | null
    box.current?.querySelector<HTMLElement>('input, [data-first]')?.focus()
    return () => { opener?.focus?.() }
  }, [])
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) { e.preventDefault(); onClose() }
      if (e.key !== 'Tab' || !box.current) return
      const items = [...box.current.querySelectorAll<HTMLElement>('button:not([disabled]), input:not([disabled])')]
      const first = items[0], last = items[items.length - 1]
      if (!first || !last) return
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus() }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus() }
    }
    document.addEventListener('keydown', key)
    return () => document.removeEventListener('keydown', key)
  }, [busy, onClose])

  async function markPaying(e: React.FormEvent) {
    e.preventDefault()
    const typed = pay || already ? undefined : parseAmount(amount)
    if (typed === null) { setError('Indiquez le montant reçu en DH (1 à 100 000, deux décimales au plus).'); return }
    setBusy('pay'); setError(null)
    try {
      const s = await adminBillingApi.markPaying(tenantId, typed)
      toast.success(already ? `« ${name} » est de nouveau Payant` : `« ${name} » est Payant : le Purchase partira à sa prochaine visite`)
      onDone(s)
    } catch (err) { setError((err as Error).message) } finally { setBusy(null) }
  }
  async function markTest() {
    setBusy('test'); setError(null)
    try { onDone(await adminBillingApi.setTestAccount(tenantId, true)); toast.success(`« ${name} » est un compte de test : rien ne part chez Meta`) }
    catch (err) { setError((err as Error).message) } finally { setBusy(null) }
  }

  return (
    <div role="dialog" aria-modal="true" aria-labelledby={titleId} aria-describedby={bodyId} onClick={() => { if (!busy) onClose() }}
      style={{ position: 'fixed', inset: 0, zIndex: 60, background: 'rgba(0,0,0,0.45)', display: 'grid', placeItems: 'center', padding: 16 }}>
      <div ref={box} onClick={(e) => e.stopPropagation()}
        style={{ width: '100%', maxWidth: 460, maxHeight: '92dvh', overflowY: 'auto', background: 'var(--card)', border: '1px solid var(--border)', borderRadius: 16, padding: 20 }}>
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10 }}>
          <h2 id={titleId} style={{ flex: 1, margin: 0, fontSize: 16, fontWeight: 750, color: 'var(--text)' }}>« {name} » est-il un client payant ?</h2>
          <button type="button" onClick={onClose} disabled={!!busy} aria-label="Fermer" style={{ background: 'none', border: 0, cursor: 'pointer', color: 'var(--text-muted)', padding: 4, margin: -4 }}><X size={18} /></button>
        </div>
        <p id={bodyId} style={{ fontSize: 13, lineHeight: 1.55, color: 'var(--text-muted)', margin: '10px 0 0' }}>
          {already
            ? 'Son Purchase est déjà parti chez Meta : il ne repartira pas.'
            : '« Payant » envoie un seul Purchase à Meta, avec le montant payé, quand il ouvrira son dashboard. Un Purchase parti ne s’annule pas : choisissez « Compte de test » pour vos propres essais.'}
        </p>
        <form onSubmit={markPaying} style={{ marginTop: 16, display: 'flex', flexDirection: 'column', gap: 14 }}>
          {!already && (pay ? (
            <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 12, padding: '12px 14px', borderRadius: 12, border: '1px solid var(--border)', background: 'var(--bg)' }}>
              <span style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>Premier paiement ({PAYMENT_LABEL[pay.source]}, {dateFr(pay.at)})</span>
              <b style={{ fontSize: 18, whiteSpace: 'nowrap', color: 'var(--text)' }}>{mad(pay.amountDh, true)}</b>
            </div>
          ) : (
            <label style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 12.5, color: 'var(--text-muted)' }}>
              Montant reçu en DH (aucun paiement validé dans Facturation : espèces, par exemple)
              <input inputMode="decimal" value={amount} onChange={(e) => { setAmount(e.target.value); setError(null) }} placeholder="189" aria-invalid={!!error} style={{ ...inputStyle, fontSize: 16 }} />
            </label>
          ))}
          {error && <div role="alert" style={{ padding: '10px 12px', borderRadius: 10, fontSize: 13, color: 'var(--destructive)', background: 'color-mix(in srgb, var(--destructive) 8%, var(--card))' }}>{error}</div>}
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button type="submit" disabled={!!busy} aria-busy={busy === 'pay'} style={{ ...btn('primary'), flex: '1 1 130px', justifyContent: 'center', minHeight: 42 }}>
              {busy === 'pay' ? <Loader2 size={15} className="animate-spin" /> : <BadgeCheck size={15} />} Payant
            </button>
            {!state.record && (
              <button type="button" onClick={markTest} disabled={!!busy} aria-busy={busy === 'test'} style={{ ...btn('ghost'), flex: '1 1 130px', justifyContent: 'center', minHeight: 42 }}>
                {busy === 'test' ? <Loader2 size={15} className="animate-spin" /> : <FlaskConical size={15} />} Compte de test
              </button>
            )}
            <button type="button" data-first onClick={onClose} disabled={!!busy} style={{ ...btn('ghost'), flex: '1 1 100px', justifyContent: 'center', minHeight: 42 }}>Plus tard</button>
          </div>
        </form>
      </div>
    </div>
  )
}
