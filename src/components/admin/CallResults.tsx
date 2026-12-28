'use client'
// Call results in the founder's « Liste d'appels » (founder's ask, 26 Dec 2026): what came of the call, one tap on
// the phone, with its history (dates). Stored by phone (API modules/leads/call-queue*.ts, table call_results), so it
// follows the person from the quiz to his account. The founder's own notes: nothing is sent to the merchant.
import { useState } from 'react'
import { toast } from 'sonner'
import { Clock, Loader2, StickyNote } from 'lucide-react'
import { adminApi, type CallItem, type CallOutcome, type CallState } from '@/lib/admin-api'
import { Badge, btn, dateFr, inputStyle } from '@/components/admin/ui'

export const OUTCOMES: { id: CallOutcome; label: string; tone: 'brand' | 'success' | 'warning' | 'destructive' | 'muted' }[] = [
  { id: 'injoignable', label: 'Injoignable', tone: 'warning' },
  { id: 'rappeler', label: 'À rappeler', tone: 'brand' },
  { id: 'interesse', label: 'Intéressé, à suivre', tone: 'success' },
  { id: 'parle_sans_suite', label: 'Parlé, sans suite', tone: 'muted' },
  { id: 'whatsapp_envoye', label: 'Message WhatsApp envoyé', tone: 'muted' },
  { id: 'pas_interesse', label: 'Pas intéressé', tone: 'destructive' },
  { id: 'pas_serieux', label: 'Pas sérieux', tone: 'destructive' },
  { id: 'mauvais_numero', label: 'Mauvais numéro', tone: 'destructive' },
  { id: 'retire', label: 'S’est retiré', tone: 'destructive' },
]
export const outcomeLabel = (o: CallOutcome) => OUTCOMES.find((x) => x.id === o)?.label ?? o

/** Quick callback times, in the phone's own time (the founder is in Morocco). Pure. */
export function callbackChoices(now = new Date()): { label: string; at: Date }[] {
  const at = (days: number, h: number) => { const d = new Date(now); d.setDate(d.getDate() + days); d.setHours(h, 0, 0, 0); return d }
  const inHour = new Date(now.getTime() + 3_600_000)
  const list = [{ label: 'Dans 1 h', at: inHour }]
  if (now.getHours() < 18) list.push({ label: 'Ce soir 19 h', at: at(0, 19) })
  list.push({ label: 'Demain 10 h', at: at(1, 10) }, { label: 'Demain 18 h', at: at(1, 18) })
  return list
}
const localInput = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16)

/** The latest result, next to the name. */
export function CallStatusBadge({ calls }: { calls: CallState | null | undefined }) {
  // A callback can come from the merchant's own choice (end of the sign-up) before any call result.
  if (calls?.callbackDue) return <Badge tone="destructive"><Clock size={11} /> À rappeler maintenant</Badge>
  if (calls?.callbackAt) return <Badge tone="brand"><Clock size={11} /> Rappel le {dateFr(calls.callbackAt, true)}</Badge>
  if (!calls?.last) return null
  const meta = OUTCOMES.find((x) => x.id === calls.last!.outcome)
  return <Badge tone={meta?.tone ?? 'muted'}>{meta?.label ?? calls.last.outcome}{calls.attempts > 1 ? ` · ${calls.attempts} appels` : ''}</Badge>
}

export default function CallResults({ item, ready, onSaved }: { item: CallItem; ready: boolean; onSaved: (calls: CallState) => void }) {
  const [busy, setBusy] = useState<CallOutcome | null>(null)
  const [callback, setCallback] = useState<string | null>(null)   // datetime-local value while « À rappeler » is open
  const [note, setNote] = useState<string | null>(null)
  const history = item.calls?.history ?? []

  async function save(outcome: CallOutcome, callbackAt?: Date) {
    if (!item.phone || busy) return
    setBusy(outcome)
    try {
      const r = await adminApi.callResult({
        phone: item.phone, tenantId: item.tenantId, sessionId: item.sessionId, outcome,
        callbackAt: callbackAt ? callbackAt.toISOString() : null, note: note?.trim() || null,
      })
      onSaved(r.calls); setCallback(null); setNote(null)
      toast.success(outcome === 'rappeler' && callbackAt ? `Rappel noté : ${dateFr(callbackAt.toISOString(), true)}` : `« ${outcomeLabel(outcome)} » noté`)
    } catch (e) { toast.error((e as Error).message) } finally { setBusy(null) }
  }

  if (!item.phone) return null
  return (
    <div style={{ borderTop: '1px solid var(--border)', padding: '12px 18px 14px', display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Résultat de l’appel</span>
        {!ready && <span style={{ fontSize: 12, color: 'var(--warning)' }}>Exécutez docs/sql/2026-12-27-call-results.sql dans Supabase pour l’activer.</span>}
      </div>
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
        {OUTCOMES.map((o) => (
          <button key={o.id} type="button" disabled={!ready || busy !== null}
            onClick={() => (o.id === 'rappeler' ? setCallback((c) => (c === null ? localInput(callbackChoices()[0]!.at) : null)) : save(o.id))}
            aria-pressed={o.id === 'rappeler' ? callback !== null : undefined}
            style={{ ...btn(o.id === 'rappeler' && callback !== null ? 'primary' : 'ghost'), padding: '8px 12px', fontSize: 13, minHeight: 40, opacity: !ready || (busy !== null && busy !== o.id) ? 0.55 : 1 }}>
            {busy === o.id && <Loader2 size={13} className="animate-spin" />} {o.label}
          </button>
        ))}
        <button type="button" disabled={!ready} onClick={() => setNote((n) => (n === null ? '' : null))}
          style={{ ...btn('ghost'), padding: '8px 12px', fontSize: 13, minHeight: 40, opacity: ready ? 1 : 0.55 }}>
          <StickyNote size={13} /> {note === null ? 'Ajouter une note' : 'Sans note'}
        </button>
      </div>
      {note !== null && (
        <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} autoFocus
          placeholder="Note gardée avec le prochain résultat (ex. : rappeler après 18 h, veut voir une démo)"
          style={{ ...inputStyle, maxWidth: 560 }} />
      )}
      {callback !== null && (
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
          <span style={{ fontSize: 13, fontWeight: 600 }}>Le rappeler :</span>
          {callbackChoices().map((c) => (
            <button key={c.label} type="button" disabled={busy !== null} onClick={() => save('rappeler', c.at)} style={{ ...btn('ghost'), padding: '8px 12px', fontSize: 13, minHeight: 40 }}>{c.label}</button>
          ))}
          <input type="datetime-local" value={callback} min={localInput(new Date())} onChange={(e) => setCallback(e.target.value)} style={{ ...inputStyle, minHeight: 40 }} aria-label="Autre date et heure" />
          <button type="button" disabled={busy !== null || !callback} onClick={() => save('rappeler', new Date(callback))} style={{ ...btn('primary'), padding: '8px 12px', fontSize: 13, minHeight: 40 }}>
            {busy === 'rappeler' ? <Loader2 size={13} className="animate-spin" /> : <Clock size={13} />} Noter
          </button>
        </div>
      )}
      {history.length > 0 && (
        <ol style={{ margin: 0, padding: 0, listStyle: 'none', display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12.5, color: 'var(--text-muted)' }}>
          {history.map((h, i) => (
            <li key={`${h.at}-${i}`}>
              <span style={{ color: 'var(--text)', fontWeight: 600 }}>{dateFr(h.at, true)}</span> · {outcomeLabel(h.outcome)}
              {h.outcome === 'rappeler' && h.callbackAt ? ` pour le ${dateFr(h.callbackAt, true)}` : ''}
              {h.note ? ` · « ${h.note} »` : ''}
            </li>
          ))}
          {(item.calls?.attempts ?? 0) > history.length && <li>… {item.calls!.attempts - history.length} plus anciens</li>}
        </ol>
      )}
    </div>
  )
}
