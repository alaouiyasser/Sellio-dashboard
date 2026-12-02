'use client'
// One proposal from Adam: a plan (goal + key results + tasks) or a new version of the Company Brief.
// Nothing is applied until the founder clicks "Qbel"; "Rfd" asks for an optional note that Adam reads later.
import { useState } from 'react'
import { Check, X, Target, FileText, ChevronDown, ChevronUp } from 'lucide-react'
import { adamApi, AdamError, type AdamProposal, type BriefPayload, type PlanPayload } from '@/lib/adam-api'
import { Badge, btn, inputStyle, dateFr } from '@/components/admin/ui'
import Markdown from './Markdown'

const STATUS: Record<AdamProposal['status'], { label: string; tone: 'warning' | 'success' | 'destructive' | 'muted' }> = {
  pending: { label: 'En attente', tone: 'warning' },
  accepted: { label: 'Acceptée', tone: 'success' },
  rejected: { label: 'Refusée', tone: 'destructive' },
  superseded: { label: 'Remplacée', tone: 'muted' },
}
const OWNER: Record<string, string> = { yasser: 'Yasser', marketing: 'Marketing', dev: 'Dev', comm: 'Communication' }
const RECURRENCE: Record<string, string> = { once: 'une fois', daily: 'chaque jour', weekly: 'chaque semaine' }

const label: React.CSSProperties = { fontSize: 11, fontWeight: 650, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.04em', margin: '12px 0 6px' }
const num = (n: number | null | undefined) => (n === null || n === undefined ? '—' : n.toLocaleString('fr-MA'))

function PlanBody({ p }: { p: PlanPayload }) {
  return (
    <div style={{ fontSize: 13, color: 'var(--text)', lineHeight: 1.55 }}>
      <div style={{ fontWeight: 650, fontSize: 14 }}>{p.goal.title}</div>
      <div style={{ color: 'var(--text-muted)', fontSize: 12.5, marginTop: 2 }}>
        {[p.goal.metric && `Mesure : ${p.goal.metric}`, p.goal.target !== null && `Cible : ${num(p.goal.target)}`, p.goal.deadline && `Échéance : ${dateFr(p.goal.deadline)}`].filter(Boolean).join(' · ')}
      </div>
      {p.goal.why && <p style={{ margin: '8px 0 0' }}>{p.goal.why}</p>}
      {p.backwards_math && (<><div style={label}>Calcul à rebours</div><div style={{ whiteSpace: 'pre-wrap' }}>{p.backwards_math}</div></>)}
      {p.hypotheses?.length > 0 && (
        <><div style={label}>Hypothèses</div><ul style={{ margin: 0, paddingLeft: 18 }}>{p.hypotheses.map((h, i) => <li key={i}>{h}</li>)}</ul></>
      )}
      {p.key_results?.length > 0 && (
        <>
          <div style={label}>Résultats clés</div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {p.key_results.map((k, i) => (
              <div key={i} style={{ display: 'flex', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap', padding: '8px 10px', borderRadius: 9, background: 'var(--bg)', border: '1px solid var(--border)' }}>
                <span style={{ fontWeight: 600 }}>KR{i + 1} · {k.metric_key}</span>
                <span style={{ color: 'var(--text-muted)', fontVariantNumeric: 'tabular-nums' }}>
                  {num(k.baseline)} → {num(k.target)}{k.deadline ? ` · ${dateFr(k.deadline)}` : ''}
                </span>
              </div>
            ))}
          </div>
        </>
      )}
      {p.tasks?.length > 0 && (
        <>
          <div style={label}>Tâches</div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {p.tasks.map((t, i) => (
              <div key={i} style={{ padding: '8px 10px', borderRadius: 9, background: 'var(--bg)', border: '1px solid var(--border)' }}>
                <div style={{ fontWeight: 600 }}>{t.title}</div>
                <div style={{ color: 'var(--text-muted)', fontSize: 12 }}>
                  {[OWNER[t.owner] ?? t.owner, t.due ? dateFr(t.due) : 'sans échéance', RECURRENCE[t.recurrence] ?? t.recurrence, t.kr_index !== null ? `KR${t.kr_index + 1}` : null].filter(Boolean).join(' · ')}
                </div>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  )
}

function BriefBody({ p, base }: { p: BriefPayload; base: number | null }) {
  const [open, setOpen] = useState(false)
  return (
    <div style={{ fontSize: 13, color: 'var(--text)', lineHeight: 1.55 }}>
      <div style={{ color: 'var(--text-muted)', fontSize: 12.5 }}>Nouvelle version écrite à partir de la v{base ?? 0}</div>
      <p style={{ margin: '8px 0 0', whiteSpace: 'pre-wrap' }}>{p.reason}</p>
      <button onClick={() => setOpen(!open)} style={{ ...btn('ghost'), marginTop: 10, padding: '6px 10px', fontSize: 12 }}>
        {open ? <ChevronUp size={14} /> : <ChevronDown size={14} />} {open ? 'Masquer le texte' : 'Lire le nouveau brief'}
      </button>
      {open && (
        <div style={{ marginTop: 10, maxHeight: 420, overflowY: 'auto', padding: '10px 12px', borderRadius: 9, background: 'var(--bg)', border: '1px solid var(--border)' }}>
          <Markdown text={p.new_content} />
        </div>
      )}
    </div>
  )
}

export default function ProposalCard({ proposal, onDecided }: { proposal: AdamProposal; onDecided: (p: AdamProposal) => void }) {
  const [rejecting, setRejecting] = useState(false)
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState<'accept' | 'reject' | null>(null)
  const [error, setError] = useState<string | null>(null)
  const s = STATUS[proposal.status]
  const isPlan = proposal.kind === 'plan'
  const Icon = isPlan ? Target : FileText

  async function decide(kind: 'accept' | 'reject') {
    setBusy(kind); setError(null)
    try {
      const r = kind === 'accept' ? await adamApi.accept(proposal.id) : await adamApi.reject(proposal.id, note)
      setRejecting(false)
      onDecided(r.proposal)
    } catch (e) {
      const err = e as AdamError
      setError(err.code === 'conflict'
        ? 'Le brief a changé depuis cette proposition. Demande à Adam de la refaire à partir de la dernière version.'
        : err.message)
      if (err.status === 409) onDecided(proposal) // state changed elsewhere: refresh
    } finally { setBusy(null) }
  }

  return (
    <div style={{ border: '1px solid color-mix(in srgb, var(--brand) 30%, var(--border))', borderRadius: 14, background: 'var(--card)', padding: 16, minWidth: 0 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginBottom: 10 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
          <Icon size={16} color="var(--brand)" style={{ flexShrink: 0 }} />
          <span style={{ fontSize: 13.5, fontWeight: 650, color: 'var(--text)' }}>{isPlan ? 'Plan proposé' : 'Mise à jour du brief'}</span>
          <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>#{proposal.id}</span>
        </div>
        <Badge tone={s.tone}>{s.label}</Badge>
      </div>

      {isPlan ? <PlanBody p={proposal.payload as PlanPayload} /> : <BriefBody p={proposal.payload as BriefPayload} base={proposal.base_brief_version} />}

      {proposal.decision_note && (
        <div style={{ marginTop: 10, fontSize: 12.5, color: 'var(--text-muted)' }}>Note du refus : {proposal.decision_note}</div>
      )}
      {error && <div style={{ marginTop: 10, fontSize: 12.5, color: 'var(--destructive)' }}>{error}</div>}

      {proposal.status === 'pending' && (
        rejecting ? (
          <div style={{ marginTop: 12, display: 'flex', flexDirection: 'column', gap: 8 }}>
            <textarea value={note} onChange={(e) => setNote(e.target.value)} maxLength={2000} rows={3}
              placeholder="Pourquoi ? (optionnel, Adam en tient compte)" style={{ ...inputStyle, resize: 'vertical', fontFamily: 'inherit' }} />
            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', flexWrap: 'wrap' }}>
              <button onClick={() => { setRejecting(false); setNote('') }} style={btn('ghost')} disabled={busy !== null}>Annuler</button>
              <button onClick={() => decide('reject')} style={btn('danger')} disabled={busy !== null}>
                <X size={14} /> {busy === 'reject' ? 'Refus…' : 'Confirmer le refus'}
              </button>
            </div>
          </div>
        ) : (
          <div style={{ marginTop: 12, display: 'flex', gap: 8, justifyContent: 'flex-end', flexWrap: 'wrap' }}>
            <button onClick={() => setRejecting(true)} style={btn('danger')} disabled={busy !== null}><X size={14} /> Rfd</button>
            <button onClick={() => decide('accept')} style={btn('primary')} disabled={busy !== null}>
              <Check size={14} /> {busy === 'accept' ? 'Application…' : 'Qbel'}
            </button>
          </div>
        )
      )}
    </div>
  )
}
