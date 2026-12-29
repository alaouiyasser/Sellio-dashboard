'use client'
// What came of a call, one tap on the phone (founder's ask, 26 Dec 2026, made smaller on 29 Dec 2026): four buttons
// (Pas répondu · Planifier · Intéressé · Pas intéressé) and « Autre » for the rest. Each result moves the person to
// its page in the « Liste d'appels ». « Planifier » gives a time, even before any call; the founder's phone gets a push
// at that time (API sweepCallReminders). Stored by phone (API modules/leads/call-queue*.ts, table call_results):
// the founder's own notes, nothing is sent to the merchant.
import { useState } from 'react'
import { toast } from 'sonner'
import { CalendarClock, Clock, Loader2, MoreHorizontal, PhoneMissed, StickyNote, ThumbsDown, ThumbsUp } from 'lucide-react'
import { adminApi, type CallItem, type CallOutcome, type CallStage, type CallState } from '@/lib/admin-api'
import { Badge, dateFr, inputStyle } from '@/components/admin/ui'

export const OUTCOMES: { id: CallOutcome; label: string; tone: 'brand' | 'success' | 'warning' | 'destructive' | 'muted' }[] = [
  { id: 'injoignable', label: 'Pas répondu', tone: 'warning' },
  { id: 'rappeler', label: 'À rappeler', tone: 'brand' },
  { id: 'planifie', label: 'Appel planifié', tone: 'brand' },
  { id: 'interesse', label: 'Intéressé', tone: 'success' },
  { id: 'parle_sans_suite', label: 'Parlé, sans suite', tone: 'muted' },
  { id: 'whatsapp_envoye', label: 'Message WhatsApp envoyé', tone: 'muted' },
  { id: 'pas_interesse', label: 'Pas intéressé', tone: 'destructive' },
  { id: 'pas_serieux', label: 'Pas sérieux', tone: 'destructive' },
  { id: 'mauvais_numero', label: 'Mauvais numéro', tone: 'destructive' },
  { id: 'retire', label: 'S’est retiré', tone: 'destructive' },
]
export const outcomeLabel = (o: CallOutcome) => OUTCOMES.find((x) => x.id === o)?.label ?? o
/** Under « Autre »: the rarer results. */
const MORE: CallOutcome[] = ['whatsapp_envoye', 'mauvais_numero', 'pas_serieux', 'retire']

/** Quick times, in the phone's own time (the founder is in Morocco). Pure. */
export function callbackChoices(now = new Date()): { label: string; at: Date }[] {
  const at = (days: number, h: number) => { const d = new Date(now); d.setDate(d.getDate() + days); d.setHours(h, 0, 0, 0); return d }
  const list = [{ label: 'Dans 1 h', at: new Date(now.getTime() + 3_600_000) }]
  if (now.getHours() < 18) list.push({ label: 'Ce soir 19 h', at: at(0, 19) })
  list.push({ label: 'Demain 10 h', at: at(1, 10) }, { label: 'Demain 18 h', at: at(1, 18) })
  return list
}
const localInput = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16)

/** The latest real call result, small, next to the name (a planned time is shown by the page itself). */
export function CallStatusBadge({ calls }: { calls: CallState | null | undefined }) {
  const last = calls?.lastCall ?? (calls?.last?.outcome !== 'planifie' ? calls?.last : null)
  if (!last) return null
  const meta = OUTCOMES.find((x) => x.id === last.outcome)
  return <Badge tone={meta?.tone ?? 'muted'}>{meta?.label ?? last.outcome}{(calls?.attempts ?? 0) > 1 ? ` · ${calls!.attempts} appels` : ''}</Badge>
}

/** One style for every chip (pressed or not): no shorthand/longhand border mix between renders. */
const chip = (on = false, grow = false): React.CSSProperties => ({
  display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6, padding: '8px 10px', minHeight: 40, borderRadius: 10,
  fontSize: 13, fontWeight: 650, cursor: 'pointer', whiteSpace: 'nowrap', flex: grow ? '1 1 0' : '0 0 auto',
  border: `1px solid ${on ? 'var(--brand)' : 'var(--border)'}`, background: on ? 'var(--brand)' : 'var(--card)', color: on ? '#fff' : 'var(--text)',
})

export default function CallResults({ item, ready, onSaved }: {
  item: CallItem; ready: boolean; onSaved: (calls: CallState, stage: CallStage | undefined, outcome: CallOutcome) => void
}) {
  const [busy, setBusy] = useState<CallOutcome | null>(null)
  /** « Planifier » open: the datetime-local value, and whether he answered and asked to be called back. */
  const [plan, setPlan] = useState<{ at: string; answered: boolean } | null>(null)
  const [more, setMore] = useState(false)
  const [note, setNote] = useState<string | null>(null)

  async function save(outcome: CallOutcome, callbackAt?: Date) {
    if (!item.phone || busy) return
    setBusy(outcome)
    try {
      const r = await adminApi.callResult({
        phone: item.phone, tenantId: item.tenantId, sessionId: item.sessionId, outcome,
        callbackAt: callbackAt ? callbackAt.toISOString() : null, note: note?.trim() || null,
      })
      setPlan(null); setNote(null); setMore(false)
      onSaved(r.calls, r.stage, outcome)
    } catch (e) { toast.error((e as Error).message) } finally { setBusy(null) }
  }
  const planAt = (d: Date) => save(plan?.answered ? 'rappeler' : 'planifie', d)

  if (!item.phone) return null
  const off = !ready || busy !== null
  const planned = !!item.calls?.callbackAt
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      {!ready && <span style={{ fontSize: 12, color: 'var(--warning)' }}>Exécutez le SQL des résultats d’appel dans Supabase pour activer ces boutons.</span>}
      <div style={{ display: 'flex', gap: 6 }}>
        <button type="button" disabled={off} onClick={() => save('injoignable')} style={{ ...chip(false, true), opacity: off && busy !== 'injoignable' ? 0.55 : 1 }}>
          {busy === 'injoignable' ? <Loader2 size={13} className="animate-spin" /> : <PhoneMissed size={13} />} Pas répondu
        </button>
        <button type="button" disabled={!ready || busy !== null} aria-pressed={plan !== null}
          onClick={() => setPlan((p) => (p ? null : { at: localInput(callbackChoices()[0]!.at), answered: false }))} style={{ ...chip(plan !== null, true), opacity: off && plan === null ? 0.55 : 1 }}>
          <CalendarClock size={13} /> {planned ? 'Changer l’heure' : 'Planifier'}
        </button>
      </div>
      <div style={{ display: 'flex', gap: 6 }}>
        <button type="button" disabled={off} onClick={() => save('interesse')} style={{ ...chip(false, true), opacity: off && busy !== 'interesse' ? 0.55 : 1 }}>
          {busy === 'interesse' ? <Loader2 size={13} className="animate-spin" /> : <ThumbsUp size={13} />} Intéressé
        </button>
        <button type="button" disabled={off} onClick={() => save('pas_interesse')} style={{ ...chip(false, true), opacity: off && busy !== 'pas_interesse' ? 0.55 : 1 }}>
          {busy === 'pas_interesse' ? <Loader2 size={13} className="animate-spin" /> : <ThumbsDown size={13} />} Pas intéressé
        </button>
        <button type="button" disabled={!ready} aria-expanded={more} aria-label="Autre résultat" title="Autre résultat" onClick={() => setMore((m) => !m)}
          style={{ ...chip(more), width: 44, padding: 0, opacity: ready ? 1 : 0.55 }}>
          <MoreHorizontal size={16} />
        </button>
      </div>

      {more && (
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          {MORE.map((o) => (
            <button key={o} type="button" disabled={off} onClick={() => save(o)} style={{ ...chip(), opacity: off && busy !== o ? 0.55 : 1 }}>
              {busy === o && <Loader2 size={13} className="animate-spin" />} {outcomeLabel(o)}
            </button>
          ))}
          <button type="button" onClick={() => setNote((n) => (n === null ? '' : null))} style={chip(note !== null)}>
            <StickyNote size={13} /> {note === null ? 'Note' : 'Sans note'}
          </button>
        </div>
      )}
      {note !== null && (
        <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} autoFocus
          placeholder="Note gardée avec le prochain résultat (ex. : veut voir une démo)" style={{ ...inputStyle, maxWidth: 560 }} />
      )}

      {plan !== null && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, padding: 12, borderRadius: 12, border: '1px solid var(--border)', background: 'color-mix(in srgb, var(--brand) 5%, var(--card))' }}>
          <span style={{ fontSize: 13, fontWeight: 650 }}>Quand l’appeler ? Vous recevrez une notification à cette heure.</span>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {callbackChoices().map((c) => (
              <button key={c.label} type="button" disabled={busy !== null} onClick={() => planAt(c.at)} style={chip()}>{c.label}</button>
            ))}
          </div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
            <input type="datetime-local" value={plan.at} min={localInput(new Date())} onChange={(e) => setPlan({ ...plan, at: e.target.value })}
              style={{ ...inputStyle, minHeight: 40 }} aria-label="Date et heure de l’appel" />
            <button type="button" disabled={busy !== null || !plan.at} onClick={() => planAt(new Date(plan.at))} style={chip(true)}>
              {busy === 'planifie' || busy === 'rappeler' ? <Loader2 size={13} className="animate-spin" /> : <Clock size={13} />} Planifier
            </button>
          </div>
          <label style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 13, color: 'var(--text-muted)', cursor: 'pointer' }}>
            <input type="checkbox" checked={plan.answered} onChange={(e) => setPlan({ ...plan, answered: e.target.checked })}
              style={{ width: 18, height: 18, accentColor: 'var(--brand)' }} />
            Il a répondu et demande qu’on le rappelle (compté comme un appel)
          </label>
          <input value={note ?? ''} onChange={(e) => setNote(e.target.value)} maxLength={300}
            placeholder="Note (facultatif) : ex. après 18 h, veut une démo" style={{ ...inputStyle, maxWidth: 560 }} />
        </div>
      )}
    </div>
  )
}

/** The history of the calls (inside the call summary). */
export function CallHistory({ calls }: { calls: CallState | null | undefined }) {
  const history = calls?.history ?? []
  if (!history.length) return null
  return (
    <ol style={{ margin: 0, padding: 0, listStyle: 'none', display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12.5, color: 'var(--text-muted)' }}>
      {history.map((h, i) => (
        <li key={`${h.at}-${i}`}>
          <span style={{ color: 'var(--text)', fontWeight: 600 }}>{dateFr(h.at, true)}</span> · {outcomeLabel(h.outcome)}
          {(h.outcome === 'rappeler' || h.outcome === 'planifie') && h.callbackAt ? ` pour le ${dateFr(h.callbackAt, true)}` : ''}
          {h.note ? ` · « ${h.note} »` : ''}
        </li>
      ))}
    </ol>
  )
}
