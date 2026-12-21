'use client'

// One user's own page (« Équipe → Performance → name »): her numbers over the period, one line per day, and her
// last calls. Call time is an estimate (from « Appeler » to the result).
import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { useParams } from 'next/navigation'
import { ArrowLeft, Loader2 } from 'lucide-react'
import PageHeader from '@/components/layout/PageHeader'
import EquipeTabs from '@/components/team/EquipeTabs'
import Badge from '@/components/confirm/Badge'
import { PeriodSwitch, Section, Tile } from '@/components/team/PerfBits'
import { tx, intlLocale } from '@/lib/i18n'
import { teamApi, ApiError, type PersonPerformance } from '@/lib/confirm-api'
import { ROLE_LABEL, PERMISSION_LABEL, fmtDuration, fmtMinutes, pct, perfRange, roleKey, type PerfPeriod } from '@/lib/confirm'

const OUTCOME_LABEL: Record<string, { label: string; tone: 'success' | 'danger' | 'warning' | 'muted' }> = {
  confirmed: { label: 'Confirmée', tone: 'success' },
  canceled: { label: 'Annulée', tone: 'danger' },
  unreachable: { label: 'Injoignable', tone: 'warning' },
  postponed: { label: 'À rappeler', tone: 'muted' },
}

const time = (iso: string | null) => (iso ? new Intl.DateTimeFormat(intlLocale(), { timeZone: 'Africa/Casablanca', hour: '2-digit', minute: '2-digit' }).format(new Date(iso)) : '—')
const dayTime = (iso: string) => new Intl.DateTimeFormat(intlLocale(), { timeZone: 'Africa/Casablanca', day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(iso))
const dayLabel = (d: string) => new Intl.DateTimeFormat(intlLocale(), { timeZone: 'UTC', weekday: 'short', day: '2-digit', month: 'short' }).format(new Date(`${d}T12:00:00Z`))

export default function PersonPerformancePage() {
  const params = useParams<{ key: string }>()
  const key = String(params?.key ?? '')
  const [period, setPeriod] = useState<PerfPeriod>('today')
  const [data, setData] = useState<PersonPerformance | null>(null)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async (p: PerfPeriod) => {
    const r = perfRange(p)
    try { setData(await teamApi.person(key, r.from, r.to)); setError(null) }
    catch (e) { setError(e instanceof ApiError ? tx(e.message) : tx('Pas de connexion. Réessayez.')) }
  }, [key])
  useEffect(() => { if (key) void load(period) }, [load, period, key])

  const m = data?.metrics
  const who = data?.person
  const isConfirm = !!who && (who.role === 'owner' || who.permissions.includes('confirm'))
  const showPack = !!m && (m.packed > 0 || who?.permissions.includes('pack'))
  const showFollow = !!m && (m.followCalls > 0 || who?.permissions.includes('follow'))
  const showReturns = !!m && (m.returnsScanned > 0 || who?.permissions.includes('returns'))

  return (
    <div className="pb-16">
      <PageHeader title={tx('Équipe')} subtitle={tx('Ce que fait chaque utilisateur, et l’équipe entière.')} />
      <EquipeTabs />
      <div className="mx-auto max-w-4xl space-y-5 px-4 pt-4 md:px-6">
        <Link href="/equipe/performance" className="inline-flex items-center gap-1 text-sm font-semibold text-muted-foreground hover:text-foreground">
          <ArrowLeft size={16} className="rtl:rotate-180" />{tx('Toute l’équipe')}
        </Link>
        {error && <p className="rounded-xl border border-border bg-card p-4 text-sm">{error}</p>}
        {!data && !error && <div className="flex justify-center py-16"><Loader2 className="animate-spin text-muted-foreground" /></div>}
        {data && m && who && (
          <>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="flex flex-wrap items-center gap-2 text-xl font-bold">{who.name}<Badge tone="brand">{tx(who.role === 'owner' ? ROLE_LABEL.owner : ROLE_LABEL[roleKey(who.role)])}</Badge>
                  {who.status === 'suspended' && <Badge tone="warning">{tx('Suspendue')}</Badge>}
                  {who.status === 'disabled' && <Badge tone="muted">{tx('Retirée')}</Badge>}</p>
                {who.role !== 'owner' && (
                  <p className="mt-1 text-sm text-muted-foreground">
                    {who.permissions.map((p) => tx(PERMISSION_LABEL[p])).join(' · ') || tx('Aucune permission')}
                    {who.share != null && who.permissions.includes('confirm') ? ` · ${tx('{0} % des nouvelles commandes', [who.share])}` : ''}
                  </p>
                )}
                {who.lastSeenAt && <p className="mt-0.5 text-xs text-muted-foreground">{tx('Vue pour la dernière fois : {0}', [dayTime(who.lastSeenAt)])}</p>}
              </div>
              <PeriodSwitch value={period} onChange={(p) => { setData(null); setPeriod(p) }} />
            </div>

            <Section title={tx('Temps')}>
              <Tile label={tx('Temps dans l’app')} value={fmtMinutes(m.appMinutes)} hint={m.daysWorked > 1 ? tx('Sur {0} jours', [m.daysWorked]) : undefined} />
              <Tile label={tx('Première activité')} value={time(m.firstAt)} hint={tx('Dernière : {0}', [time(m.lastAt)])} />
              <Tile label={tx('Pauses de plus de 10 min')} value={m.breaks} hint={m.breaks ? fmtMinutes(m.breakMinutes) : undefined} />
              {isConfirm && <Tile label={tx('Appels par heure')} value={m.callsPerHour ?? '—'} />}
            </Section>

            {isConfirm && (
              <>
                <Section title={tx('Confirmation')}>
                  <Tile label={tx('Appels')} value={m.calls} hint={tx('{0} commandes appelées', [m.ordersCalled])} />
                  <Tile label={tx('Taux de confirmation')} value={pct(m.confirmRate)} hint={tx('{0} confirmées', [m.confirmed])} tone="good" />
                  <Tile label={tx('Taux d’annulation')} value={pct(m.cancelRate)} hint={tx('{0} annulées', [m.canceled])} tone="bad" />
                  <Tile label={tx('Injoignables')} value={pct(m.unreachableRate)} hint={tx('{0} à rappeler', [m.postponed])} />
                </Section>
                <Section title={tx('Appels (durée estimée)')}>
                  <Tile label={tx('Temps en appel')} value={fmtDuration(m.callMeasured ? m.callTotalMs : null)} hint={tx('Sur {0} appels mesurés', [m.callMeasured])} />
                  <Tile label={tx('Durée moyenne d’un appel')} value={fmtDuration(m.callAvgMs)} hint={tx('Médiane : {0}', [fmtDuration(m.callMedianMs)])} />
                  <Tile label={tx('Attente avant le 1er appel')} value={fmtDuration(m.waitMedianMs)} hint={tx('Médiane, depuis l’arrivée de la commande')} />
                  <Tile label={tx('Taux de livraison')} value={pct(m.deliveryRate)} hint={tx('{0} livrées, {1} retournées', [m.delivered, m.returned])} />
                </Section>
              </>
            )}
            {(showPack || showReturns) && (
              <Section title={tx('Emballage et retours')}>
                {showPack && <Tile label={tx('Colis emballés')} value={m.packed} hint={m.packAvgMs != null ? tx('{0} par colis', [fmtDuration(m.packAvgMs)]) : undefined} />}
                {showReturns && <Tile label={tx('Retours scannés')} value={m.returnsScanned} />}
              </Section>
            )}
            {showFollow && (
              <Section title={tx('Suivi livraison')}>
                <Tile label={tx('Appels de suivi')} value={m.followCalls} hint={tx('{0} clients joints', [m.followReached])} />
                <Tile label={tx('Livrés après suivi')} value={m.followDelivered} tone="good" />
                <Tile label={tx('Retournés après suivi')} value={m.followReturned} tone="bad" />
              </Section>
            )}

            {data.daily.length > 1 && (
              <section className="overflow-x-auto rounded-2xl border border-border bg-card">
                <p className="border-b border-border p-4 font-semibold">{tx('Jour par jour')}</p>
                <table className="w-full text-sm">
                  <thead className="text-xs text-muted-foreground">
                    <tr className="text-start">
                      <th className="p-3 text-start font-medium">{tx('Jour')}</th>
                      <th className="p-3 text-start font-medium">{tx('Dans l’app')}</th>
                      {isConfirm && <th className="p-3 text-start font-medium">{tx('Appels')}</th>}
                      {isConfirm && <th className="p-3 text-start font-medium">{tx('Confirmation')}</th>}
                      {isConfirm && <th className="p-3 text-start font-medium">{tx('Annulation')}</th>}
                      {showPack && <th className="p-3 text-start font-medium">{tx('Emballés')}</th>}
                      {showFollow && <th className="p-3 text-start font-medium">{tx('Suivi')}</th>}
                      {showReturns && <th className="p-3 text-start font-medium">{tx('Retours')}</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {data.daily.map((d) => (
                      <tr key={d.day}>
                        <td className="p-3 font-medium">{dayLabel(d.day)}</td>
                        <td className="p-3">{fmtMinutes(d.appMinutes)}</td>
                        {isConfirm && <td className="p-3">{d.calls}</td>}
                        {isConfirm && <td className="p-3">{pct(d.confirmRate)}</td>}
                        {isConfirm && <td className="p-3">{pct(d.cancelRate)}</td>}
                        {showPack && <td className="p-3">{d.packed}</td>}
                        {showFollow && <td className="p-3">{d.followCalls}</td>}
                        {showReturns && <td className="p-3">{d.returnsScanned}</td>}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </section>
            )}

            {isConfirm && data.recent.length > 0 && (
              <section className="rounded-2xl border border-border bg-card">
                <p className="border-b border-border p-4 font-semibold">{tx('Derniers appels')}</p>
                <ul className="divide-y divide-border">
                  {data.recent.map((c, i) => {
                    const o = OUTCOME_LABEL[c.outcome] ?? { label: c.outcome, tone: 'muted' as const }
                    return (
                      <li key={`${c.orderId}-${i}`}>
                        <Link href={`/orders/${c.orderId}`} className="flex items-center gap-3 p-3 text-sm hover:bg-muted/50">
                          <span className="w-28 shrink-0 text-muted-foreground">{dayTime(c.at)}</span>
                          <Badge tone={o.tone}>{tx(o.label)}</Badge>
                          <span className="ms-auto text-muted-foreground">{c.callMs != null ? `~${fmtDuration(c.callMs)}` : '—'}</span>
                        </Link>
                      </li>
                    )
                  })}
                </ul>
              </section>
            )}
            <p className="text-xs text-muted-foreground">{tx('Durée des appels : estimée de « Appeler » jusqu’au résultat (sonnerie comprise), car le téléphone ne donne pas la vraie durée à une app web. Temps dans l’app : minutes où l’app est ouverte à l’écran.')}</p>
          </>
        )}
      </div>
    </div>
  )
}
