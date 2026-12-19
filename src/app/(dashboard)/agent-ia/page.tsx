'use client'
// « Agent IA »: how the AI confirmation agent performs (orders it handled, confirmation rate, delay, messages,
// what it cost), which orders it handles (« Confirmation par l’IA », moved from Paramètres) and the WhatsApp number
// it writes from (moved from Intégrations).
import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { ArrowDown, ArrowUp, Loader2, Sparkles } from 'lucide-react'
import PageHeader from '@/components/layout/PageHeader'
import PeriodFilter from '@/components/common/PeriodFilter'
import CountUp from '@/components/common/CountUp'
import AiModeSettings from '@/components/billing/AiModeSettings'
import { useBilling } from '@/components/billing/useBilling'
import IntegrationsManager from '@/components/integrations/IntegrationsManager'
import { Figure, card, grid } from '@/components/clients/ui'
import { useIsMobile } from '@/hooks/useIsMobile'
import { usePagePeriod } from '@/hooks/usePagePeriod'
import { periodQuery } from '@/lib/period'
import { fetchAgentStats } from '@/lib/customers-api'
import { fmtMinutes, rateChange, type AgentStats } from '@/lib/customers'
import { tx, intlLocale } from '@/lib/i18n'

const num = (n: number) => new Intl.NumberFormat(intlLocale()).format(Math.round(n))
const pct1 = (n: number) => `${new Intl.NumberFormat(intlLocale(), { maximumFractionDigits: 1 }).format(n)} %`
const dh2 = (n: number) => `${new Intl.NumberFormat(intlLocale(), { maximumFractionDigits: 2 }).format(n)} DH`

function Change({ points }: { points: number | null }) {
  if (points == null || points === 0) return null
  const up = points > 0
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 2, color: up ? 'var(--success)' : '#DC2626', fontWeight: 650 }}>
      {up ? <ArrowUp size={12} /> : <ArrowDown size={12} />}{new Intl.NumberFormat(intlLocale(), { maximumFractionDigits: 1 }).format(Math.abs(points))} {tx('pts')}
    </span>
  )
}

/** Orders per day: confirmed (blue), cancelled (red), the rest (grey), stacked. Pure CSS, no chart library. */
function Daily({ days }: { days: AgentStats['daily'] }) {
  const max = Math.max(1, ...days.map((d) => d.received))
  const fmt = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString(intlLocale(), { day: '2-digit', month: 'short' })
  return (
    <div style={{ ...card, padding: 16 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        <div style={{ fontWeight: 700, fontSize: 14 }}>{tx('Commandes traitées par jour')}</div>
        <div style={{ display: 'flex', gap: 12, fontSize: 12, color: 'var(--text-muted)' }}>
          <span><i style={{ display: 'inline-block', width: 9, height: 9, borderRadius: 2, background: 'var(--brand)', marginInlineEnd: 5 }} />{tx('Confirmées')}</span>
          <span><i style={{ display: 'inline-block', width: 9, height: 9, borderRadius: 2, background: '#EF4444', marginInlineEnd: 5 }} />{tx('Annulées')}</span>
          <span><i style={{ display: 'inline-block', width: 9, height: 9, borderRadius: 2, background: 'var(--border)', marginInlineEnd: 5 }} />{tx('Autres')}</span>
        </div>
      </div>
      <div dir="ltr" style={{ display: 'flex', alignItems: 'flex-end', gap: days.length > 40 ? 1 : 3, height: 140, marginTop: 14 }}>
        {days.map((d) => {
          const other = Math.max(0, d.received - d.confirmed - d.cancelled)
          return (
            <div key={d.day} title={`${fmt(d.day)} · ${tx('{0} reçues, {1} confirmées, {2} annulées', [num(d.received), num(d.confirmed), num(d.cancelled)])}`}
              style={{ flex: 1, minWidth: 2, height: `${(d.received / max) * 100}%`, display: 'flex', flexDirection: 'column-reverse', borderRadius: 3, overflow: 'hidden', background: d.received ? undefined : 'transparent' }}>
              <div style={{ height: `${d.received ? (d.confirmed / d.received) * 100 : 0}%`, background: 'var(--brand)' }} />
              <div style={{ height: `${d.received ? (d.cancelled / d.received) * 100 : 0}%`, background: '#EF4444' }} />
              <div style={{ height: `${d.received ? (other / d.received) * 100 : 0}%`, background: 'var(--border)' }} />
            </div>
          )
        })}
      </div>
      {days.length > 1 && (
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11.5, color: 'var(--text-tertiary)', marginTop: 6 }} dir="ltr">
          <span>{fmt(days[0]!.day)}</span><span>{fmt(days[days.length - 1]!.day)}</span>
        </div>
      )}
    </div>
  )
}

export default function AgentIaPage() {
  const isMobile = useIsMobile()
  const { modular } = useBilling()
  const [period, setPeriod, periodReady] = usePagePeriod('agent-ia')
  const query = periodQuery(period)
  // The figures of the last answered period stay on screen while the next one loads.
  const [res, setRes] = useState<{ query: string; data: AgentStats | null } | null>(null)
  const data = res?.data ?? null
  const loading = !periodReady || res?.query !== query

  useEffect(() => {
    if (!periodReady) return
    let alive = true
    fetchAgentStats(query)
      .then((d) => { if (alive) setRes({ query, data: d }) })
      .catch((e) => { if (alive) { setRes((r) => ({ query, data: r?.data ?? null })); toast.error((e as Error).message) } })
    return () => { alive = false }
  }, [query, periodReady])

  const a = data?.agent
  const h2: React.CSSProperties = { fontSize: 15, fontWeight: 700, margin: '8px 0 10px' }

  return (
    <div>
      <PageHeader title={tx('Agent IA')} subtitle={tx('L’IA confirme vos commandes avec vos clients sur WhatsApp. Ses résultats, ses réglages et son numéro.')} />
      <div style={{ padding: isMobile ? 16 : '16px 24px 64px', display: 'flex', flexDirection: 'column', gap: 16, maxWidth: 1100 }}>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <PeriodFilter value={period} onChange={setPeriod} />
          {loading && <Loader2 className="h-4 w-4 animate-spin" style={{ color: 'var(--text-muted)' }} />}
        </div>

        {!data || !a ? (
          loading ? null : <div style={{ ...card, padding: 24, color: 'var(--text-muted)', fontSize: 14 }}>{tx('Les résultats de l’agent ne sont pas disponibles pour le moment.')}</div>
        ) : a.received === 0 ? (
          <div style={{ ...card, padding: 24, display: 'flex', gap: 12, alignItems: 'center', color: 'var(--text-muted)', fontSize: 14 }}>
            <Sparkles size={20} color="var(--brand)" /> {tx('Aucune commande confirmée par l’IA sur cette période.')}
          </div>
        ) : (
          <>
            <div style={grid(170)}>
              <Figure label={tx('Taux de confirmation')} tone="positive"
                value={a.confirmationRate == null ? '-' : <CountUp value={a.confirmationRate} decimals={1} format={pct1} />}
                hint={<span style={{ display: 'inline-flex', gap: 6, flexWrap: 'wrap' }}>{tx('{0} sur {1} commandes', [num(a.confirmed), num(a.received)])} <Change points={rateChange(a.confirmationRate, data.previous.confirmationRate)} /></span>} />
              <Figure label={tx('Commandes confirmées')} value={<CountUp value={a.confirmed} format={num} />} hint={tx('Par l’IA sur WhatsApp')} />
              <Figure label={tx('Annulées par le client')} tone={a.cancelled ? 'negative' : undefined} value={<CountUp value={a.cancelled} format={num} />}
                hint={a.cancelRate == null ? undefined : tx('{0} des commandes', [pct1(a.cancelRate)])} />
              <Figure label={tx('Délai de confirmation')} value={fmtMinutes(a.medianConfirmMinutes) ?? '-'} hint={tx('Moitié des commandes confirmées en moins de ce temps')} />
              <Figure label={tx('Passées à vous')} value={<CountUp value={a.handedOff} format={num} />} hint={tx('Client injoignable ou demande à traiter par vous')} />
              <Figure label={tx('En cours')} value={<CountUp value={a.waiting} format={num} />} hint={tx('L’IA attend la réponse du client')} />
              <Figure label={tx('Taux de livraison')} value={a.deliveryRate == null ? '-' : pct1(a.deliveryRate)}
                hint={tx('{0} livrées, {1} retournées', [num(a.delivered), num(a.returned)])} />
              <Figure label={tx('Messages WhatsApp')} value={<CountUp value={data.messages.sent + data.messages.received} format={num} />}
                hint={tx('{0} envoyés, {1} reçus', [num(data.messages.sent), num(data.messages.received)])} />
              {modular && (
                <Figure label={tx('Coût de l’IA')} value={dh2(data.spent.dh)} hint={tx('{0} confirmation(s) payée(s)', [num(data.spent.confirmations)])} />
              )}
            </div>

            {data.daily.length > 1 && <Daily days={data.daily} />}

            {data.manual.received > 0 && (
              <div style={{ ...card, padding: '14px 16px', fontSize: 13.5, color: 'var(--text)' }}>
                <div style={{ fontWeight: 700, marginBottom: 4 }}>{tx('Confirmées par vous au téléphone')}</div>
                {tx('{0} commandes, {1} confirmées ({2}). L’IA : {3}.', [
                  num(data.manual.received), num(data.manual.confirmed),
                  data.manual.confirmationRate == null ? '-' : pct1(data.manual.confirmationRate),
                  a.confirmationRate == null ? '-' : pct1(a.confirmationRate),
                ])}
              </div>
            )}
            {data.understood.replies > 0 && data.understood.rate != null && (
              <div style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>
                {tx('L’IA a compris {0} des réponses de vos clients ({1} sur {2}).', [pct1(data.understood.rate), num(data.understood.understood), num(data.understood.replies)])}
              </div>
            )}
          </>
        )}

        <section>
          <h2 style={h2}>{tx('Réglages')}</h2>
          {modular ? <AiModeSettings /> : (
            <div style={{ ...card, padding: '14px 16px', fontSize: 13.5, color: 'var(--text-muted)' }}>
              {tx('Toutes vos commandes sont confirmées par l’IA sur WhatsApp.')}
            </div>
          )}
        </section>

        <section>
          <IntegrationsManager scope="whatsapp" embedded />
        </section>
      </div>
    </div>
  )
}
