'use client'
// The merchant's decision after calling the customer (technical spec « Manual buttons »): « Confirmer »,
// « Annuler », « Injoignable » (optional recall date) and « Reporter » (recall date required). Each call is
// logged on the order; the AI fee held on the order, if any, comes back.
import { useState } from 'react'
import { CheckCircle2, XCircle, PhoneOff, CalendarClock } from 'lucide-react'
import { recallError, type ManualAction } from '@/lib/billing'
import { billingApi, BillingApiError } from '@/lib/billing-api'
import { tx } from '@/lib/i18n'

/** datetime-local value one hour from now, in the browser's time. */
const inAnHour = () => { const d = new Date(Date.now() + 3_600_000 - new Date().getTimezoneOffset() * 60_000); return d.toISOString().slice(0, 16) }

export default function ManualConfirm({ tenantId, order, onDone }: {
  tenantId: string; order: { id: string; status: string; call_attempts?: number | null; recall_at?: string | null }; onDone: () => void
}) {
  const [ask, setAsk] = useState<ManualAction | null>(null)
  const [recall, setRecall] = useState(inAnHour())
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState<ManualAction | null>(null)
  const [error, setError] = useState<string | null>(null)

  async function run(action: ManualAction) {
    const needsDate = action === 'postpone' || action === 'unreachable'
    if (needsDate && ask !== action) { setAsk(action); setError(null); return }
    const when = needsDate && recall ? new Date(recall).toISOString() : null
    const err = recallError(action, when)
    if (err) { setError(tx(err)); return }
    if (action === 'cancel' && !window.confirm(tx('Annuler cette commande ?'))) return
    setBusy(action); setError(null)
    try { await billingApi.manualConfirm(tenantId, order.id, action, when, note.trim() || null); setAsk(null); setNote(''); onDone() }
    catch (e) { setError(e instanceof BillingApiError ? e.message : tx('Action impossible, réessayez')) }
    finally { setBusy(null) }
  }

  const btn = (bg: string, fg = '#fff'): React.CSSProperties => ({ height: 38, padding: '0 12px', borderRadius: 10, border: 0, background: bg, color: fg, fontWeight: 600, fontSize: 13, display: 'inline-flex', alignItems: 'center', gap: 6, cursor: 'pointer' })
  return (
    <div style={{ background: 'var(--card)', border: '1px solid var(--border)', borderRadius: 16, padding: 16, textAlign: 'start' }}>
      <div style={{ fontWeight: 700, fontSize: 14 }}>{tx('Appelez le client, puis indiquez sa réponse')}</div>
      {!!order.call_attempts && <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 4 }}>{tx('{0} appel(s) sans réponse', [order.call_attempts])}</div>}
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 12 }}>
        <button onClick={() => run('confirm')} disabled={!!busy} style={btn('var(--success)')}><CheckCircle2 size={15} />{tx('Confirmer')}</button>
        <button onClick={() => run('cancel')} disabled={!!busy} style={btn('var(--destructive)')}><XCircle size={15} />{tx('Annuler')}</button>
        <button onClick={() => run('unreachable')} disabled={!!busy} style={btn('var(--separator)', 'var(--text)')}><PhoneOff size={15} />{tx('Injoignable')}</button>
        <button onClick={() => run('postpone')} disabled={!!busy} style={btn('var(--separator)', 'var(--text)')}><CalendarClock size={15} />{tx('Reporter')}</button>
      </div>
      {ask && (
        <div style={{ marginTop: 12, display: 'flex', flexDirection: 'column', gap: 8 }}>
          <label style={{ fontSize: 12, color: 'var(--text-muted)' }}>{ask === 'postpone' ? tx('Rappeler le client le') : tx('Rappeler le client le (facultatif)')}</label>
          <input type="datetime-local" value={recall} onChange={(e) => setRecall(e.target.value)} style={{ height: 38, padding: '0 10px', borderRadius: 10, border: '1px solid var(--border)', background: 'var(--bg)', color: 'var(--text)', maxWidth: 260 }} />
          <input placeholder={tx('Note (facultatif)')} value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} style={{ height: 38, padding: '0 10px', borderRadius: 10, border: '1px solid var(--border)', background: 'var(--bg)', color: 'var(--text)' }} />
          <div><button onClick={() => run(ask)} disabled={!!busy} style={btn('var(--brand)')}>{busy ? tx('Envoi…') : tx('Enregistrer')}</button></div>
        </div>
      )}
      {error && <div role="alert" style={{ fontSize: 13, color: 'var(--destructive)', marginTop: 10 }}>{error}</div>}
    </div>
  )
}
