'use client'

// « Équipe → Performance » (founder, 20 Dec 2026): the whole team over a period, then one line per user (by the
// name the merchant gave her) with an arrow to her own page. Call time is an estimate (from « Appeler » to the
// result): a web app cannot read the phone's call log.
import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { ChevronRight, Loader2 } from 'lucide-react'
import PageHeader from '@/components/layout/PageHeader'
import EquipeTabs from '@/components/team/EquipeTabs'
import Badge from '@/components/confirm/Badge'
import { PeriodSwitch, Section, Tile } from '@/components/team/PerfBits'
import { tx } from '@/lib/i18n'
import { teamApi, ApiError, type TeamPerformance, type PerfMetrics } from '@/lib/confirm-api'
import { ROLE_LABEL, fmtDuration, fmtMinutes, pct, perfRange, roleKey, type PerfPeriod } from '@/lib/confirm'

/** The one line under a user's name: what her role is judged on. */
function summary(m: PerfMetrics): string {
  const parts: string[] = []
  if (m.calls) parts.push(tx('{0} appels', [m.calls]), tx('{0} confirmées', [pct(m.confirmRate)]))
  if (m.packed) parts.push(tx('{0} colis emballés', [m.packed]))
  if (m.followCalls) parts.push(tx('{0} appels de suivi', [m.followCalls]))
  if (m.returnsScanned) parts.push(tx('{0} retours scannés', [m.returnsScanned]))
  if (m.appMinutes) parts.push(tx('{0} dans l’app', [fmtMinutes(m.appMinutes)]))
  return parts.length ? parts.join(' · ') : tx('Aucune activité sur la période')
}

export default function TeamPerformancePage() {
  const [period, setPeriod] = useState<PerfPeriod>('today')
  const [data, setData] = useState<TeamPerformance | null>(null)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async (p: PerfPeriod) => {
    const r = perfRange(p)
    try { setData(await teamApi.performance(r.from, r.to)); setError(null) }
    catch (e) { setError(e instanceof ApiError ? tx(e.message) : tx('Pas de connexion. Réessayez.')) }
  }, [])
  useEffect(() => { void load(period) }, [load, period])

  const t = data?.team
  return (
    <div className="pb-16">
      <PageHeader title={tx('Équipe')} subtitle={tx('Ce que fait chaque utilisateur, et l’équipe entière.')} />
      <EquipeTabs />
      <div className="mx-auto max-w-4xl space-y-5 px-4 pt-4 md:px-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-lg font-bold">{tx('Toute l’équipe')}</p>
          <PeriodSwitch value={period} onChange={(p) => { setData(null); setPeriod(p) }} />
        </div>
        {error && <p className="rounded-xl border border-border bg-card p-4 text-sm">{error}</p>}
        {!t && !error && <div className="flex justify-center py-16"><Loader2 className="animate-spin text-muted-foreground" /></div>}
        {t && (
          <>
            <Section title={tx('Confirmation')}>
              <Tile label={tx('Appels')} value={t.calls} hint={tx('{0} commandes appelées', [t.ordersCalled])} />
              <Tile label={tx('Taux de confirmation')} value={pct(t.confirmRate)} hint={tx('{0} confirmées', [t.confirmed])} tone="good" />
              <Tile label={tx('Taux d’annulation')} value={pct(t.cancelRate)} hint={tx('{0} annulées', [t.canceled])} tone="bad" />
              <Tile label={tx('Taux de livraison')} value={pct(t.deliveryRate)} hint={tx('{0} livrées, {1} retournées', [t.delivered, t.returned])} />
            </Section>
            <Section title={tx('Temps')}>
              <Tile label={tx('Temps dans l’app')} value={fmtMinutes(t.appMinutes)} hint={tx('{0} pauses', [t.breaks])} />
              <Tile label={tx('Appels par heure')} value={t.callsPerHour ?? '—'} />
              <Tile label={tx('Durée moyenne d’un appel')} value={fmtDuration(t.callAvgMs)} hint={tx('Estimée, sur {0} appels', [t.callMeasured])} />
              <Tile label={tx('Attente avant le 1er appel')} value={fmtDuration(t.waitMedianMs)} hint={tx('Médiane')} />
            </Section>
            {(t.packed > 0 || t.returnsScanned > 0 || t.followCalls > 0) && (
              <Section title={tx('Emballage, suivi et retours')}>
                <Tile label={tx('Colis emballés')} value={t.packed} hint={t.packAvgMs != null ? tx('{0} par colis', [fmtDuration(t.packAvgMs)]) : undefined} />
                <Tile label={tx('Retours scannés')} value={t.returnsScanned} />
                <Tile label={tx('Appels de suivi')} value={t.followCalls} hint={tx('{0} clients joints', [t.followReached])} />
                <Tile label={tx('Livrés après suivi')} value={t.followDelivered} hint={tx('{0} retournés', [t.followReturned])} />
              </Section>
            )}

            <section className="rounded-2xl border border-border bg-card">
              <p className="border-b border-border p-4 font-semibold">{tx('Chaque utilisateur')}</p>
              {data!.users.length === 0
                ? <p className="p-6 text-center text-sm text-muted-foreground">{tx('Aucun utilisateur.')} <Link href="/equipe" className="font-semibold text-brand underline">{tx('Ajouter un utilisateur')}</Link></p>
                : <ul className="divide-y divide-border">
                    {data!.users.map((u) => (
                      <li key={u.key}>
                        <Link href={`/equipe/performance/${u.key}`} className="flex items-center gap-3 p-4 hover:bg-muted/50">
                          <div className="min-w-0 flex-1">
                            <p className="flex flex-wrap items-center gap-2 font-semibold">{u.name}<Badge tone="brand">{tx(u.role === 'owner' ? ROLE_LABEL.owner : ROLE_LABEL[roleKey(u.role)])}</Badge>
                              {u.status === 'suspended' && <Badge tone="warning">{tx('Suspendue')}</Badge>}</p>
                            <p className="mt-0.5 truncate text-sm text-muted-foreground">{summary(u.metrics)}</p>
                          </div>
                          <ChevronRight size={18} className="shrink-0 text-muted-foreground rtl:rotate-180" />
                        </Link>
                      </li>
                    ))}
                  </ul>}
            </section>
            <p className="text-xs text-muted-foreground">{tx('Durée des appels : estimée de « Appeler » jusqu’au résultat (sonnerie comprise), car le téléphone ne donne pas la vraie durée à une app web. Temps dans l’app : minutes où l’app est ouverte à l’écran.')}</p>
          </>
        )}
      </div>
    </div>
  )
}
