'use client'
// Founder console → Leads: merchants who passed the quiz AND connected an API carrier themselves or asked for a
// setup. Sorted by score (volume first, then carrier), newest first on ties. Pipeline read from the data.
import { Fragment, useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { toast } from 'sonner'
import {
  BarChart3, CheckCircle2, ChevronDown, ChevronUp, Copy, ExternalLink, Flame, Loader2, MessageCircle, RefreshCw, Sprout, TrendingUp,
  type LucideIcon,
} from 'lucide-react'
import { adminApi, type Lead, type LeadStage, type LeadTier } from '@/lib/admin-api'
import { BUCKET_LABEL, PAIN_LABEL, SOURCE_LABEL, WEBSITE_LABEL } from '@/lib/quiz-labels'
import { Badge, Card, ErrorBox, PageHead, Skeleton, btn, dateFr, td, th } from '@/components/admin/ui'

const TIER: Record<LeadTier, { label: string; icon: LucideIcon; tone: 'destructive' | 'warning' | 'brand' | 'success' }> = {
  tres_gros: { label: 'Très gros', icon: Flame, tone: 'destructive' },
  gros: { label: 'Gros', icon: TrendingUp, tone: 'warning' },
  moyen: { label: 'Moyen', icon: BarChart3, tone: 'brand' },
  petit: { label: 'Petit', icon: Sprout, tone: 'success' },
}
const STAGE: Record<LeadStage, { label: string; tone: 'success' | 'brand' | 'warning' | 'muted' }> = {
  premier_colis_livre: { label: '1er colis livré', tone: 'success' },
  livraison_connectee: { label: 'Livraison connectée', tone: 'success' },
  boutique_creee: { label: 'Boutique créée', tone: 'brand' },
  setup_fait: { label: 'Setup fait', tone: 'brand' },
  setup_demande: { label: 'Setup demandé', tone: 'warning' },
  nouveau: { label: 'Nouveau', tone: 'muted' },
}
const MOMENT: Record<string, string> = { matin: 'Matin', apres_midi: 'Après-midi', soir: 'Soir' }

const carrierText = (l: Lead) =>
  l.carrierChoice === 'autre' ? `Autre : ${l.carrierOtherName ?? '—'}` : l.carrierChoice ? l.carrierChoice.charAt(0).toUpperCase() + l.carrierChoice.slice(1) : '—'
const painsText = (l: Lead) => l.pains.map((p) => (p === 'other' && l.painOther ? `Autre : ${l.painOther}` : PAIN_LABEL[p] ?? p)).join(' · ')

export default function AdminLeadsPage() {
  const [rows, setRows] = useState<Lead[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [openId, setOpenId] = useState<string | null>(null)
  const [stage, setStage] = useState<LeadStage | 'all'>('all')

  const load = useCallback(() => {
    adminApi.leads().then((l) => { setRows(l); setError(null) }).catch((e) => setError(e.message))
  }, [])
  useEffect(load, [load])

  const shown = useMemo(() => (rows ?? []).filter((l) => stage === 'all' || l.stage === stage), [rows, stage])
  const counts = useMemo(() => {
    const c: Partial<Record<LeadStage, number>> = {}
    for (const l of rows ?? []) c[l.stage] = (c[l.stage] ?? 0) + 1
    return c
  }, [rows])

  async function setupDone(l: Lead) {
    setBusy(l.id)
    try { await adminApi.leadSetupDone(l.id); toast.success('Setup marqué comme fait'); load() }
    catch (e) { toast.error((e as Error).message) } finally { setBusy(null) }
  }

  return (
    <div style={{ padding: 24, display: 'flex', flexDirection: 'column', gap: 18, maxWidth: 1280 }}>
      <PageHead title="Leads" subtitle="Quiz réussi + livraison connectée ou setup demandé. Triés par score."
        right={<button onClick={load} style={btn('ghost')}><RefreshCw size={14} /> Actualiser</button>} />

      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
        {(['all', ...Object.keys(STAGE)] as Array<LeadStage | 'all'>).map((s) => (
          <button key={s} onClick={() => setStage(s)} style={{
            ...btn(stage === s ? 'primary' : 'ghost'), padding: '6px 11px', fontSize: 12,
          }}>{s === 'all' ? `Tous (${rows?.length ?? 0})` : `${STAGE[s].label} (${counts[s] ?? 0})`}</button>
        ))}
      </div>

      {error ? <ErrorBox message={error} onRetry={load} /> : !rows ? <Skeleton h={300} /> : (
        <Card pad={false}>
          {shown.length === 0 ? (
            <div style={{ padding: 24, fontSize: 13, color: 'var(--text-muted)' }}>Aucun lead pour le moment.</div>
          ) : (
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                <thead>
                  <tr>
                    <th style={th}>Boutique</th><th style={th}>Score</th><th style={th}>Commandes / jour</th>
                    <th style={th}>Livraison</th><th style={th}>Pipeline</th><th style={th}>Contact</th><th style={th}>Lead depuis</th><th style={th} />
                  </tr>
                </thead>
                <tbody>
                  {shown.map((l) => {
                    const T = TIER[l.tier]
                    const open = openId === l.id
                    const canSetup = !l.setupDoneAt && (l.stage === 'setup_demande' || l.stage === 'nouveau')
                    return (
                      <Fragment key={l.id}>
                        <tr>
                          <td style={{ ...td, whiteSpace: 'normal', minWidth: 220 }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                              <Link href={`/admin/merchants/${l.tenantId}`} style={{ fontWeight: 650, color: 'var(--text)', textDecoration: 'none' }}>{l.shopName ?? '—'}</Link>
                              {l.duplicate && <Badge tone="warning"><Copy size={11} /> Doublon</Badge>}
                            </div>
                            <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 3, lineHeight: 1.45 }}>{painsText(l) || '—'}</div>
                          </td>
                          <td style={td}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                              <span style={{ fontWeight: 700 }}>{l.score}</span>
                              <Badge tone={T.tone}><T.icon size={11} /> {T.label}</Badge>
                            </div>
                          </td>
                          <td style={td}>{BUCKET_LABEL[l.ordersBucket] ?? l.ordersBucket}</td>
                          <td style={td}>
                            {carrierText(l)}{l.carrierConnected && <span style={{ marginInlineStart: 6 }}><Badge tone="success">connectée</Badge></span>}
                          </td>
                          <td style={td}>
                            <Badge tone={STAGE[l.stage].tone}>{STAGE[l.stage].label}</Badge>
                            {l.setupRequest?.status === 'pending' && <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 3 }}>Rappel : {MOMENT[l.setupRequest.preferredMoment] ?? l.setupRequest.preferredMoment}</div>}
                          </td>
                          <td style={td}>
                            {l.waLink ? (
                              <a href={l.waLink} target="_blank" rel="noopener noreferrer" style={{ ...btn('ghost'), padding: '5px 10px', fontSize: 12, textDecoration: 'none' }}>
                                <MessageCircle size={13} /> WhatsApp
                              </a>
                            ) : '—'}
                          </td>
                          <td style={td}>{dateFr(l.createdAt, true)}</td>
                          <td style={{ ...td, textAlign: 'right' }}>
                            <div style={{ display: 'inline-flex', gap: 6 }}>
                              {canSetup && (
                                <button disabled={busy === l.id} onClick={() => setupDone(l)} style={{ ...btn('primary'), padding: '5px 10px', fontSize: 12 }}>
                                  {busy === l.id ? <Loader2 size={13} className="animate-spin" /> : <CheckCircle2 size={13} />} Setup fait
                                </button>
                              )}
                              <button aria-label="Détails" onClick={() => setOpenId(open ? null : l.id)} style={{ ...btn('ghost'), padding: '5px 8px' }}>
                                {open ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                              </button>
                            </div>
                          </td>
                        </tr>
                        {open && (
                          <tr>
                            <td colSpan={8} style={{ ...td, whiteSpace: 'normal', background: 'color-mix(in srgb, var(--brand) 3%, transparent)' }}>
                              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '10px 24px', fontSize: 12.5 }}>
                                <Info label="Nom">{l.fullName}</Info>
                                <Info label="Ville">{l.city}</Info>
                                <Info label="WhatsApp">{l.phone}</Info>
                                <Info label="Email">{l.email}</Info>
                                <Info label="Instagram / site">
                                  {l.shopLink ? <a href={l.shopLink} target="_blank" rel="noopener noreferrer" style={{ color: 'var(--brand)' }}>{l.shopLink.replace(/^https:\/\//, '')} <ExternalLink size={11} /></a> : null}
                                </Info>
                                <Info label="Commandes via">{l.orderSource ? SOURCE_LABEL[l.orderSource] ?? l.orderSource : null}</Info>
                                <Info label="Site">{l.website ? WEBSITE_LABEL[l.website] ?? l.website : null}</Info>
                                <Info label="Devenu lead par">{l.reason === 'carrier_connected' ? 'Livraison connectée' : 'Demande de setup'}</Info>
                                <Info label="Campagne">{[l.utm.campaign, l.utm.content].filter(Boolean).join(' / ') || null}</Info>
                                <Info label="Source">{[l.utm.source, l.utm.medium].filter(Boolean).join(' / ') || null}</Info>
                                <Info label="Setup fait">{l.setupDoneAt ? dateFr(l.setupDoneAt, true) : null}</Info>
                              </div>
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}
    </div>
  )
}

function Info({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <div style={{ fontSize: 11, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '.04em' }}>{label}</div>
      <div style={{ color: 'var(--text)', marginTop: 2, wordBreak: 'break-word' }}>{children ?? '—'}</div>
    </div>
  )
}
