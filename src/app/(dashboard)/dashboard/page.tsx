'use client'

import { useEffect, useState, useMemo } from 'react'
import { useIsMobile } from '@/hooks/useIsMobile'
import { createClient } from '@/lib/supabase'
import PageHeader from '@/components/layout/PageHeader'
import StartChecklist from '@/components/onboarding/StartChecklist'
import { useLang } from '@/components/layout/LanguageProvider'
import PeriodFilter from '@/components/common/PeriodFilter'
import { usePagePeriod } from '@/hooks/usePagePeriod'
import dynamic from 'next/dynamic'
// recharts (~100 kB) in its own chunk: the figures show first, the charts right after, in a box of the same height.
const chartBox = (h: number) => function ChartLoading() { return <div aria-hidden style={{ height: h, borderRadius: 10, background: 'color-mix(in srgb, var(--border) 35%, transparent)' }} /> }
const OrdersChart = dynamic(() => import('@/components/charts/OrdersChart'), { ssr: false, loading: chartBox(200) })
import {
  Package, CheckCircle2, Truck, Wallet, Calendar, MapPin, Clock, ArrowRight, ArrowUp, ArrowDown,
  PhoneCall, PencilLine, Send, ClipboardCheck, AlertTriangle, Users,
} from 'lucide-react'
import Link from 'next/link'
import { TODO, TODO_ORDER, TODO_STATUSES, todoCounts, kpisOf, changeOf, previousPeriod, type TodoKey, type DashOrder } from '@/lib/dashboard-view'
import { orderCity, orderItems, itemName, statusLabel, customerName, productsLine } from '@/lib/order-view'
import { ordersInPeriod, spanDays, type Period } from '@/lib/period'
import { tx, intlLocale } from '@/lib/i18n'
import { fmtDate, maParts, maMidnight } from '@/lib/tz'
import { sessionUser } from '@/lib/session-user'
import CountUp from '@/components/common/CountUp'

const OLIVE = 'var(--brand)'
const TODO_ICON: Record<TodoKey, typeof PhoneCall> = { toCall: PhoneCall, changes: PencilLine, toShip: Send, toSettle: ClipboardCheck, late: AlertTriangle }
const TONE: Record<string, string> = { warning: 'var(--warning)', danger: 'var(--destructive)', brand: 'var(--brand)' }

/** ↑ 12 % / ↓ 3 pts against the previous period; nothing when there is nothing to compare. */
function Change({ value, unit, invert = false }: { value: number | null; unit: '%' | 'pts'; invert?: boolean }) {
  if (value == null || value === 0) return null
  const good = invert ? value < 0 : value > 0
  return (
    <span title={tx('Par rapport à la période précédente')} style={{ display: 'inline-flex', alignItems: 'center', gap: 2, fontSize: 11.5, fontWeight: 650, color: good ? 'var(--success)' : 'var(--destructive)' }}>
      {value > 0 ? <ArrowUp size={12} /> : <ArrowDown size={12} />}
      {Math.abs(value).toLocaleString(intlLocale(), { maximumFractionDigits: 1 })}{unit === '%' ? ' %' : ` ${tx('pts')}`}
    </span>
  )
}

export default function OverviewPage() {
  const supabase = createClient()
  const { t, locale } = useLang()
  const isMobile = useIsMobile()

  const [loading, setLoading] = useState(true)
  const [period, setPeriod, periodReady] = usePagePeriod('dashboard')
  const [orders, setOrders] = useState<any[]>([])
  const [previous, setPrevious] = useState<DashOrder[] | null>(null)
  const [open, setOpen] = useState<DashOrder[] | null>(null)
  const [companyName, setCompanyName] = useState('')

  useEffect(() => { if (periodReady) fetchData(period) }, [period, periodReady])

  // « À faire maintenant » does not depend on the period: every open order that waits on the merchant.
  useEffect(() => {
    sessionUser(supabase).then(async ({ data: { user } }) => {
      if (!user) return
      const base = 'status, delivery_tracking_code, carrier_code_pending, out_for_delivery_at'
      const read = (cols: string) => supabase.from('orders').select(cols).eq('tenant_id', user.id).neq('source', 'test')
        .in('status', [...TODO_STATUSES]).limit(5000)
      // archived_at / deleted_at exist once docs/sql/2026-12-18-orders-archive.sql ran; before that, read without them.
      let r = await read(`${base}, archived_at, deleted_at`)
      if (r.error) r = await read(base)
      const rows = ((r.data ?? []) as unknown as Array<DashOrder & { archived_at?: string | null; deleted_at?: string | null }>)
      setOpen(rows.filter((o) => !o.archived_at && !o.deleted_at))
    })
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  async function fetchData(p: Period) {
    setLoading(true)
    const { data: { user } } = await sessionUser(supabase)
    if (!user) return
    const prev = previousPeriod(p)
    const [rows, before, { data: tenant }] = await Promise.all([
      ordersInPeriod(supabase, user.id, p).catch(() => []),
      ordersInPeriod(supabase, user.id, { key: 'custom', ...prev }, 'status, confirmed_at, total_price, deleted_at').catch(() => null),
      supabase.from('tenants').select('company_name').eq('id', user.id).single(),
    ])
    if (tenant?.company_name) setCompanyName(tenant.company_name)
    setOrders(rows)
    setPrevious(before)
    setLoading(false)
  }

  const s = useMemo(() => {
    const k = kpisOf(orders)
    const cities: Record<string, number> = {}
    orders.forEach((o) => { const c = orderCity(o); if (c) cities[c] = (cities[c] ?? 0) + 1 })
    const products: Record<string, number> = {}
    orders.filter((o) => o.status === 'delivered').forEach((o) => orderItems(o).forEach((it: any) => {
      const n = itemName(it); products[n] = (products[n] ?? 0) + (Number(it.quantity) || 1)
    }))
    return {
      ...k,
      topCities: Object.entries(cities).map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value).slice(0, 5),
      topProducts: Object.entries(products).map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value).slice(0, 5),
      recent: orders.slice(0, 6),
    }
  }, [orders, locale])
  const before = useMemo(() => (previous ? kpisOf(previous) : null), [previous])
  const todo = useMemo(() => (open ? todoCounts(open) : null), [open])

  // One point per hour for a single day, per day up to 3 months, per month beyond.
  const chart = useMemo(() => {
    const days = spanDays(period)
    const mode: 'hour' | 'day' | 'month' = days <= 1 ? 'hour' : days <= 92 ? 'day' : 'month'
    // Buckets in Casablanca time, like the period itself (lib/tz).
    const keyOf = (d: Date) => mode === 'hour' ? `${String(maParts(d).h).padStart(2, '0')}h`
      : mode === 'day' ? fmtDate(d, { day: '2-digit', month: '2-digit' })
      : fmtDate(d, { month: 'short', year: '2-digit' })
    const buckets = new Map<string, number>()
    const step = (d: Date) => { const p = maParts(d); return mode === 'hour' ? new Date(d.getTime() + 3_600_000) : mode === 'day' ? maMidnight(p.y, p.m, p.d + 1) : maMidnight(p.y, p.m + 1, 1) }
    for (let d = new Date(period.from); d < period.to; d = step(d)) buckets.set(keyOf(d), 0)
    for (const o of orders) { const k = keyOf(new Date(o.created_at)); if (buckets.has(k)) buckets.set(k, (buckets.get(k) ?? 0) + 1) }
    return [...buckets.entries()].map(([date, count]) => ({ date, count }))
  }, [orders, period, locale])

  const card: React.CSSProperties = { background: 'var(--card)', border: '1px solid var(--border)', borderRadius: 16, padding: 20 }

  const todoKeys = todo ? TODO_ORDER.filter((k) => todo[k] > 0) : []
  const nf = (n: number) => n.toLocaleString(intlLocale())
  const pctf = (n: number) => `${n.toLocaleString(intlLocale(), { maximumFractionDigits: 1 })} %`
  const kpiCards = [
    { label: tx('Commandes'), icon: Package, accent: 'var(--brand)', value: s.total, fmt: nf, sub: tx('{0} confirmées · {1} annulées', [nf(s.confirmed), nf(s.cancelled)]),
      change: <Change value={changeOf(s.total, before?.total ?? null, 'amount')} unit="%" /> },
    { label: tx('Taux de confirmation'), icon: CheckCircle2, accent: 'var(--success)', value: s.confirmRate, fmt: pctf, sub: tx('Commandes confirmées par le client'),
      change: <Change value={changeOf(s.confirmRate, before?.confirmRate ?? null, 'rate')} unit="pts" /> },
    { label: tx('Taux de livraison'), icon: Truck, accent: 'var(--brand)', value: s.deliveryRate, fmt: pctf, sub: tx('{0} livrées · {1} retournées', [nf(s.delivered), nf(s.returned)]),
      change: <Change value={changeOf(s.deliveryRate, before?.deliveryRate ?? null, 'rate')} unit="pts" /> },
    { label: tx('Chiffre d’affaires livré'), icon: Wallet, accent: 'var(--brand)', value: s.revenue, fmt: (n: number) => `${nf(Math.round(n))} ${tx('MAD')}`, sub: tx('Commandes livrées sur la période'),
      change: <Change value={changeOf(s.revenue, before?.revenue ?? null, 'amount')} unit="%" />, strong: true },
  ]

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      <PageHeader title={t('nav.dashboard')} subtitle={companyName || tx('Vue d’ensemble de votre activité')} end={<PeriodFilter value={period} onChange={setPeriod} />} />
      <div style={{ flex: 1, overflow: 'auto', overflowX: 'hidden', padding: isMobile ? 12 : '16px 24px 24px' }}>
        <StartChecklist where="dashboard" />

        {/* What waits on the merchant right now (whatever the period): one tile per kind, opening those orders. */}
        {todo && (
          <section aria-label={tx('À faire maintenant')} style={{ marginBottom: 16 }}>
            <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--text)', marginBottom: 8 }}>{tx('À faire maintenant')}</div>
            {todoKeys.length === 0 ? (
              <div style={{ ...card, padding: '12px 16px', display: 'flex', alignItems: 'center', gap: 8, fontSize: 13.5, color: 'var(--text-muted)' }}>
                <CheckCircle2 size={17} color="var(--success)" /> {tx('Rien ne vous attend : toutes vos commandes avancent.')}
              </div>
            ) : (
              <div style={{ display: 'grid', gridTemplateColumns: isMobile ? 'repeat(2, 1fr)' : `repeat(${Math.min(todoKeys.length, 5)}, minmax(0, 1fr))`, gap: 10 }}>
                {todoKeys.map((k) => {
                  const Icon = TODO_ICON[k]
                  const tone = TONE[TODO[k].tone]!
                  return (
                    <Link key={k} href={TODO[k].href} data-press title={tx(TODO[k].hint)} style={{
                      display: 'flex', alignItems: 'center', gap: 12, padding: '12px 14px', borderRadius: 14, textDecoration: 'none', color: 'var(--text)',
                      background: `color-mix(in srgb, ${tone} 7%, var(--card))`, border: `1px solid color-mix(in srgb, ${tone} 28%, var(--border))`,
                    }}>
                      <span style={{ width: 36, height: 36, borderRadius: 10, display: 'grid', placeItems: 'center', flexShrink: 0, background: `color-mix(in srgb, ${tone} 15%, transparent)`, color: tone }}>
                        <Icon size={18} strokeWidth={2.2} />
                      </span>
                      <span style={{ minWidth: 0, flex: 1 }}>
                        <span style={{ display: 'block', fontSize: 22, fontWeight: 800, lineHeight: 1.1, color: tone }}>{nf(todo[k])}</span>
                        <span style={{ display: 'block', fontSize: 12.5, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{tx(TODO[k].label)}</span>
                      </span>
                      <ArrowRight size={15} className="rtl:rotate-180" style={{ color: 'var(--text-tertiary)', flexShrink: 0 }} />
                    </Link>
                  )
                })}
              </div>
            )}
          </section>
        )}

        {loading ? (
          <div style={{ padding: 60, textAlign: 'center', color: 'var(--text-muted)' }}>{tx("Chargement...")}</div>
        ) : (<>
        <div data-guide="kpis" style={{ width: '100%', display: 'grid', gridTemplateColumns: isMobile ? 'repeat(2, 1fr)' : 'repeat(4, 1fr)', gap: isMobile ? 8 : 14, marginBottom: 16 }}>
          {kpiCards.map((k) => {
            const Icon = k.icon
            const strong = 'strong' in k && k.strong
            return (
              <div key={k.label} style={{
                background: strong ? 'linear-gradient(135deg, var(--brand), #2A12D6)' : 'var(--card)',
                border: strong ? '1px solid transparent' : '1px solid var(--border)', borderRadius: 14, padding: isMobile ? '14px' : '16px 18px',
                color: strong ? '#fff' : 'var(--text)',
              }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                  <span style={{ fontSize: 12.5, fontWeight: 600, color: strong ? 'rgba(255,255,255,.82)' : 'var(--text-muted)' }}>{k.label}</span>
                  <Icon size={17} strokeWidth={2.2} color={strong ? 'var(--brand-accent)' : k.accent} />
                </div>
                <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, flexWrap: 'wrap', marginTop: 8 }}>
                  <span style={{ fontSize: 26, fontWeight: 800, letterSpacing: '-0.5px' }}>
                    {k.value == null ? '—' : <CountUp value={k.value} decimals={Number.isInteger(k.value) ? 0 : 1} format={k.fmt} />}
                  </span>
                  {strong ? <span style={{ filter: 'brightness(1.6)' }}>{k.change}</span> : k.change}
                </div>
                <div style={{ fontSize: 11.5, marginTop: 4, color: strong ? 'rgba(255,255,255,.7)' : 'var(--text-muted)' }}>{k.sub}</div>
              </div>
            )
          })}
        </div>

        <div style={{ ...card, marginBottom: 16 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 7, fontWeight: 600, fontSize: 14, color: 'var(--text)', marginBottom: 16 }}>
            <Calendar size={16} strokeWidth={2.2} color="var(--brand)" /> {t('chart.orders')}
          </div>
          <OrdersChart data={chart} period={String(spanDays(period))} />
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr 1fr', gap: 16, marginBottom: 16 }}>
          {[
            { title: t('top.cities'), icon: MapPin, data: s.topCities, color: OLIVE, suffix: '' },
            { title: t('top.products'), icon: Package, data: s.topProducts, color: 'var(--chart-2)', suffix: ` ${t('top.sales')}` },
          ].map(({ title, icon: Icon, data, color, suffix }) => (
            <div key={title} style={card}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 7, fontWeight: 600, fontSize: 14, color: 'var(--text)', marginBottom: 16 }}><Icon size={16} strokeWidth={2.2} color={color} /> {title}</div>
              {data.length === 0 ? <div style={{ color: 'var(--text-muted)', fontSize: 13 }}>—</div> : data.map((r, i) => (
                <div key={i} style={{ marginBottom: 12 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, marginBottom: 4 }}>
                    <span style={{ color: 'var(--text)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: '70%' }}>{r.name}</span>
                    <span style={{ color, fontWeight: 700 }}>{r.value}{suffix}</span>
                  </div>
                  <div style={{ height: 4, borderRadius: 4, background: 'var(--border)' }}>
                    <div style={{ width: `${(r.value / (data[0]?.value ?? 1)) * 100}%`, height: '100%', borderRadius: 4, background: color }} />
                  </div>
                </div>
              ))}
            </div>
          ))}
          <Link href="/clients" data-press style={{ ...card, textDecoration: 'none', color: 'var(--text)', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 12 }}>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 7, fontWeight: 600, fontSize: 14, marginBottom: 8 }}><Users size={16} strokeWidth={2.2} color="var(--brand)" /> {tx('Vos clients')}</div>
              <div style={{ fontSize: 13, color: 'var(--text-muted)', lineHeight: 1.5 }}>{tx('Qui commande le plus, qui retourne ses colis, qui est fidèle : tout est dans « Analyse clients ».')}</div>
            </div>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 13, fontWeight: 650, color: 'var(--brand)' }}>{tx('Voir l’analyse clients')} <ArrowRight size={14} className="rtl:rotate-180" /></span>
          </Link>
        </div>

        <div style={{ background: 'var(--card)', border: '1px solid var(--border)', borderRadius: 16, overflow: 'hidden' }}>
          <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ display: 'flex', alignItems: 'center', gap: 7, fontWeight: 600, fontSize: 14, color: 'var(--text)' }}><Clock size={16} strokeWidth={2.2} color="var(--brand)" /> {t('orders.recent')}</span>
            <Link href="/orders" style={{ display: 'inline-flex', alignItems: 'center', gap: 3, fontSize: 12, color: OLIVE, textDecoration: 'none', fontWeight: 600 }}>{t('orders.seeAll')} <ArrowRight size={13} strokeWidth={2.4} className="rtl:rotate-180" /></Link>
          </div>
          <div className="table-scroll"><table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr style={{ background: 'var(--sidebar)' }}>
                {[tx("Client"), tx("Produit"), t('table.city'), t('table.amount'), t('table.status')].map((h) => (
                  <th key={h} style={{ padding: '9px 16px', textAlign: 'start', fontSize: 10, fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {s.recent.length === 0 && <tr><td colSpan={5} style={{ padding: 24, textAlign: 'center', color: 'var(--text-muted)', fontSize: 13 }}>{tx("Aucune commande sur cette période.")}</td></tr>}
              {s.recent.map((o, i) => {
                const st = statusLabel(o.status, locale)
                return (
                  <tr key={i} style={{ borderTop: '1px solid var(--border)', cursor: 'pointer' }} onClick={() => window.location.href = `/orders/${o.id}`}>
                    <td style={{ padding: '12px 16px', fontSize: 12, color: 'var(--text)' }}>
                      <div style={{ fontWeight: 600 }}>{customerName(o) || o.customer_phone}</div>
                      {customerName(o) && <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{o.customer_phone}</div>}
                    </td>
                    <td style={{ padding: '12px 16px', fontSize: 12, color: 'var(--text)', maxWidth: 220, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{productsLine(o) || '—'}</td>
                    <td style={{ padding: '12px 16px', fontSize: 12, color: 'var(--text-muted)' }}>{orderCity(o) || '—'}</td>
                    <td style={{ padding: '12px 16px', fontSize: 12, fontWeight: 600, color: 'var(--text)', whiteSpace: 'nowrap' }}>{o.total_price ? tx("{0} MAD", [o.total_price]) : '—'}</td>
                    <td style={{ padding: '12px 16px' }}><span style={{ padding: '3px 8px', borderRadius: 5, background: st.bg, color: st.color, fontSize: 11, fontWeight: 600, whiteSpace: 'nowrap' }}>{tx(st.label)}</span></td>
                  </tr>
                )
              })}
            </tbody>
          </table></div>
        </div>
        </>)}
      </div>
    </div>
  )
}
