'use client'
// Founder console → Funnel of the quiz /demarrer: visitors per question, stops per reason, accounts, leads,
// pains among passed quizzes and among leads. Grouped by ad (utm_campaign / utm_content) to compare them.
import { useCallback, useEffect, useState } from 'react'
import { Ban, Filter, RefreshCw, Target, UserPlus, Users } from 'lucide-react'
import { adminApi, type FunnelGroup, type QuizFunnel, type QuizFunnelRow } from '@/lib/admin-api'
import { PAIN_LABEL } from '@/lib/quiz-labels'
import { Bar, Card, ErrorBox, Kpi, PageHead, PeriodPicker, Skeleton, btn, int, pct, td, th } from '@/components/admin/ui'

const GROUPS: Array<{ id: FunnelGroup; label: string }> = [
  { id: 'none', label: 'Total' }, { id: 'utm_campaign', label: 'Par campagne' }, { id: 'utm_content', label: 'Par publicité' },
]
const STEPS: Array<{ key: keyof QuizFunnelRow['reached'] | 'visitors' | 'passed' | 'accounts' | 'leads'; label: string }> = [
  { key: 'visitors', label: 'Q1 · Commandes / jour' },
  { key: 'q2', label: 'Q2 · Problèmes' },
  { key: 'q3', label: 'Q3 · Origine des commandes' },
  { key: 'q4', label: 'Q4 · Site (ou sautée)' },
  { key: 'q5', label: 'Q5 · Société de livraison' },
  { key: 'q6', label: 'Q6 · Boutique & contact' },
  { key: 'passed', label: 'Quiz réussi' },
  { key: 'accounts', label: 'Compte créé' },
  { key: 'leads', label: 'Lead' },
]
const PAIN_KEYS = ['no_site', 'messages_overload', 'carrier_entry', 'disorganized', 'other']

const valueOf = (r: QuizFunnelRow, k: (typeof STEPS)[number]['key']) =>
  k === 'visitors' || k === 'passed' || k === 'accounts' || k === 'leads' ? r[k] : r.reached[k]
const rate = (a: number, b: number) => (b > 0 ? (a / b) * 100 : null)

export default function AdminFunnelPage() {
  const [days, setDays] = useState(30)
  const [group, setGroup] = useState<FunnelGroup>('none')
  const [data, setData] = useState<QuizFunnel | null>(null)
  const [error, setError] = useState<string | null>(null)

  // Refresh / retry button: shows the skeleton again, then the new numbers.
  const load = useCallback(() => {
    setData(null)
    adminApi.quizFunnel(days, group).then((d) => { setData(d); setError(null) }).catch((e) => setError(e.message))
  }, [days, group])
  // Period or grouping changed: fetch, and drop a late answer from an older choice.
  useEffect(() => {
    let current = true
    adminApi.quizFunnel(days, group)
      .then((d) => { if (current) { setData(d); setError(null) } })
      .catch((e) => { if (current) setError(e.message) })
    return () => { current = false }
  }, [days, group])

  const t = data?.total
  return (
    <div style={{ padding: 24, display: 'flex', flexDirection: 'column', gap: 18, maxWidth: 1280 }}>
      <PageHead title="Funnel /demarrer" subtitle="Du premier écran du quiz jusqu’au lead."
        right={<div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}><PeriodPicker value={days} onChange={setDays} /><button onClick={load} style={btn('ghost')}><RefreshCw size={14} /></button></div>} />

      {error ? <ErrorBox message={error} onRetry={load} /> : !data || !t ? (data && !t ? <Card><div style={{ fontSize: 13, color: 'var(--text-muted)' }}>Aucun visiteur sur la période.</div></Card> : <Skeleton h={300} />) : (
        <>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 12 }}>
            <Kpi label="Visiteurs" value={int(t.visitors)} icon={Users} />
            <Kpi label="Quiz réussis" value={int(t.passed)} sub={`${pct(rate(t.passed, t.visitors))} des visiteurs`} icon={Filter} tone="success" />
            <Kpi label="Comptes" value={int(t.accounts)} sub={`${pct(rate(t.accounts, t.passed))} des quiz réussis`} icon={UserPlus} />
            <Kpi label="Leads" value={int(t.leads)} sub={`${pct(rate(t.leads, t.accounts))} des comptes`} icon={Target} tone="success" />
            <Kpi label="Arrêts" value={int(t.stoppedZero + t.stoppedNoCarrier)} sub={`0 commande : ${int(t.stoppedZero)} · sans livreur : ${int(t.stoppedNoCarrier)} · retours bloqués : ${int(data.blockedReentries)}`} icon={Ban} tone="warning" />
          </div>

          <div style={{ display: 'inline-flex', gap: 6 }}>
            {GROUPS.map((g) => (
              <button key={g.id} onClick={() => setGroup(g.id)} style={{ ...btn(group === g.id ? 'primary' : 'ghost'), padding: '6px 11px', fontSize: 12 }}>{g.label}</button>
            ))}
          </div>

          {group === 'none' ? (
            <Card title="Étapes" icon={Filter}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {STEPS.map((s) => {
                  const v = valueOf(t, s.key)
                  return (
                    <div key={s.key} style={{ display: 'grid', gridTemplateColumns: '220px 1fr 110px', gap: 12, alignItems: 'center', fontSize: 13 }}>
                      <span style={{ color: 'var(--text)' }}>{s.label}</span>
                      <Bar value={rate(v, t.visitors) ?? 0} tone={s.key === 'leads' ? 'success' : 'brand'} height={8} />
                      <span style={{ textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>{int(v)} <span style={{ color: 'var(--text-muted)' }}>({pct(rate(v, t.visitors))})</span></span>
                    </div>
                  )
                })}
                <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>Q4 sautée (« pas de site ») : {int(t.websiteSkipped)}</div>
              </div>
            </Card>
          ) : (
            <Card title={group === 'utm_campaign' ? 'Par campagne (utm_campaign)' : 'Par publicité (utm_content)'} icon={Filter} pad={false}>
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                  <thead><tr>
                    <th style={th}>{group === 'utm_campaign' ? 'Campagne' : 'Publicité'}</th>
                    {STEPS.map((s) => <th key={s.key} style={th}>{s.label.split(' · ')[0]}</th>)}
                    <th style={th}>Arrêt 0</th><th style={th}>Arrêt livreur</th><th style={th}>Lead / visiteur</th>
                  </tr></thead>
                  <tbody>
                    {data.rows.map((r) => (
                      <tr key={r.key}>
                        <td style={{ ...td, fontWeight: 600 }}>{r.key}</td>
                        {STEPS.map((s) => <td key={s.key} style={td}>{int(valueOf(r, s.key))}</td>)}
                        <td style={td}>{int(r.stoppedZero)}</td><td style={td}>{int(r.stoppedNoCarrier)}</td>
                        <td style={td}>{pct(rate(r.leads, r.visitors))}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          )}

          <Card title="Problèmes déclarés" icon={Target} pad={false}>
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                <thead><tr>
                  <th style={th}>{group === 'none' ? 'Problème' : group === 'utm_campaign' ? 'Campagne' : 'Publicité'}</th>
                  {group === 'none' ? <><th style={th}>Quiz réussis</th><th style={th}>Leads</th></>
                    : PAIN_KEYS.map((p) => <th key={p} style={th} title={PAIN_LABEL[p]}>{PAIN_LABEL[p]}</th>)}
                </tr></thead>
                <tbody>
                  {group === 'none' ? PAIN_KEYS.map((p) => (
                    <tr key={p}>
                      <td style={td}>{PAIN_LABEL[p]}</td>
                      <td style={td}>{int(t.pains.passed[p])} <span style={{ color: 'var(--text-muted)' }}>({pct(rate(t.pains.passed[p] ?? 0, t.passed))})</span></td>
                      <td style={td}>{int(t.pains.leads[p])} <span style={{ color: 'var(--text-muted)' }}>({pct(rate(t.pains.leads[p] ?? 0, t.leads))})</span></td>
                    </tr>
                  )) : data.rows.map((r) => (
                    <tr key={r.key}>
                      <td style={{ ...td, fontWeight: 600 }}>{r.key}</td>
                      {PAIN_KEYS.map((p) => <td key={p} style={td}>{int(r.pains.passed[p])} <span style={{ color: 'var(--text-muted)' }}>/ {int(r.pains.leads[p])} lead</span></td>)}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </>
      )}
    </div>
  )
}
