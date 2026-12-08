'use client'
// Ma boutique — « Visites » card (online store only): today / 7 days / 30 days tiles + 30-day chart.
// Today = unique visitors (« Visiteurs »). 7 / 30 days = sum of daily visitors (« Visites »): the visitor id
// changes every day by design, so the same person on two days counts twice. Conversion = commandes / visites.
// Indicative numbers (anonymous, no cookie): never used for billing or credits.
import { useEffect, useState } from 'react'
import { Eye } from 'lucide-react'
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, Legend } from 'recharts'
import { intlLocale, tx } from '@/lib/i18n'
import { storeApi, type StoreVisitStats, type VisitTotals } from '@/lib/store-api'
import { card, h2, muted } from './ui'

const fmtPct = (n: number) => `${n.toLocaleString(intlLocale(), { maximumFractionDigits: 1 })} %`
const shortDay = (day: string) => {
  try { return new Date(`${day}T12:00:00Z`).toLocaleDateString(intlLocale(), { day: 'numeric', month: 'short', timeZone: 'UTC' }) } catch { return day }
}

function Tile({ title, t, visitsLabel }: { title: string; t: VisitTotals; visitsLabel: string }) {
  return (
    <div style={{ border: '1px solid var(--border)', borderRadius: 12, padding: 14, minWidth: 0 }}>
      <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-muted)', marginBottom: 6 }}>{title}</div>
      <div style={{ fontSize: 24, fontWeight: 800, color: 'var(--text)', lineHeight: 1.1 }}>{t.visits.toLocaleString(intlLocale())}</div>
      <div style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 8 }}>{visitsLabel}</div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: '2px 10px', fontSize: 12.5, color: 'var(--text)' }}>
        <span style={{ color: 'var(--text-muted)' }}>{tx('Pages vues')}</span><b>{t.pageViews.toLocaleString(intlLocale())}</b>
        <span style={{ color: 'var(--text-muted)' }}>{tx('Produits vus')}</span><b>{t.productViews.toLocaleString(intlLocale())}</b>
        <span style={{ color: 'var(--text-muted)' }}>{tx('Commandes / visites')}</span><b dir="ltr">{fmtPct(t.conversionPct)}</b>
      </div>
    </div>
  )
}

export default function StoreVisitsCard() {
  const [data, setData] = useState<StoreVisitStats | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let alive = true
    storeApi.visits().then((d) => { if (alive) setData(d) }).catch(() => { if (alive) setFailed(true) })
    return () => { alive = false }
  }, [])

  if (failed) return null
  if (data && !data.store?.online) return null

  const series = (data?.series ?? []).map((d) => ({ ...d, label: shortDay(d.day) }))
  const visitsName = tx('Visites'), ordersName = tx('Commandes')

  return (
    <div style={{ ...card, marginBottom: 16 }}>
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10, marginBottom: 14 }}>
        <Eye size={20} style={{ color: 'var(--brand)', flexShrink: 0, marginTop: 2 }} aria-hidden />
        <div>
          <h2 style={h2}>{tx('Visites de votre boutique')}</h2>
          <p style={muted}>{tx('Comptées de façon anonyme, sans cookie. Vos propres visites depuis « Voir ma boutique » ne sont pas comptées. Chiffres indicatifs.')}</p>
        </div>
      </div>

      {!data ? (
        <p style={muted}>{tx('Chargement…')}</p>
      ) : (<>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 10, marginBottom: 16 }}>
          <Tile title={tx("Aujourd'hui")} t={data.today} visitsLabel={tx('Visiteurs')} />
          <Tile title={tx('7 jours')} t={data.last7} visitsLabel={tx('Visites')} />
          <Tile title={tx('30 jours')} t={data.last30} visitsLabel={tx('Visites')} />
        </div>
        <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-muted)', marginBottom: 6 }}>{tx('30 derniers jours')}</div>
        <div dir="ltr">
          <ResponsiveContainer width="100%" height={200}>
            <LineChart data={series} margin={{ top: 5, right: 5, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
              <XAxis dataKey="label" tick={{ fontSize: 10, fill: 'var(--text-muted)' }} tickLine={false} axisLine={false} interval="preserveStartEnd" minTickGap={24} />
              <YAxis tick={{ fontSize: 10, fill: 'var(--text-muted)' }} tickLine={false} axisLine={false} width={30} allowDecimals={false} />
              <Tooltip contentStyle={{ background: 'var(--card)', border: '1px solid var(--border)', borderRadius: 8, fontSize: 12 }} />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              <Line type="monotone" dataKey="visits" name={visitsName} stroke="var(--brand)" strokeWidth={2} dot={false} activeDot={{ r: 4 }} />
              <Line type="monotone" dataKey="orders" name={ordersName} stroke="var(--success)" strokeWidth={2} dot={false} activeDot={{ r: 4 }} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </>)}
    </div>
  )
}
