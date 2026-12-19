'use client'

// Prévisions: expected orders, deliveries and cash for the next 7 or 30 days per product (every source), and for the
// Sellio store stock, when each variant runs out and how much to order. Read-only.
// API: GET /api/forecast (sellio/apps/api/src/modules/forecast/forecast.ts). Types and helpers: lib/forecast.ts.
import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import Link from 'next/link'
import { AlertTriangle, ArrowDownRight, ArrowUpRight, Download, Info, Loader2, Minus, PackageSearch, RotateCw, Search, Store, TrendingUp } from 'lucide-react'
import PageHeader from '@/components/layout/PageHeader'
import { fetchForecast } from '@/lib/forecast-api'
import {
  CONFIDENCE_HINT, CONFIDENCE_LABEL, COVER_MAX, HORIZONS, LEAD_MAX, SETTINGS_KEY, STOCK_FILTERS, STOCK_FILTER_LABEL, STOCK_LABEL, STOCK_TONE,
  countFor, countText, daysBetween, daysLeftWhole, forecastQuery, matchesStockFilter, orderListCsv, paceParts, parseCover, parseLead, pctText,
  readSettings, trendText, trendTone, writeSettings,
  type Confidence, type Forecast, type Horizon, type ProductForecast, type StockFilter, type StockForecast, type StockSettings,
} from '@/lib/forecast'
import { fmtDh } from '@/lib/storefront'
import { dayOnly, fmtDate, fmtDateTime } from '@/lib/tz'
import { tx, intlLocale } from '@/lib/i18n'
import { useIsMobile } from '@/hooks/useIsMobile'
import { useBilling } from '@/components/billing/useBilling'
import { useStoreMode } from '@/components/billing/useStoreMode'
import { storeHref } from '@/lib/store-mode'

const card: React.CSSProperties = { background: 'var(--card)', border: '1px solid var(--border)', borderRadius: 14 }
const input: React.CSSProperties = { height: 36, padding: '0 12px', borderRadius: 10, border: '1px solid var(--border)', background: 'var(--bg)', color: 'var(--text)', fontSize: 13, outline: 'none' }
const btn: React.CSSProperties = { display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6, height: 34, padding: '0 14px', borderRadius: 10, border: '1px solid var(--border)', background: 'transparent', color: 'var(--text)', fontSize: 12.5, fontWeight: 600, cursor: 'pointer', whiteSpace: 'nowrap' }
const primary: React.CSSProperties = { ...btn, background: 'var(--brand)', borderColor: 'var(--brand)', color: '#fff' }
const muted: React.CSSProperties = { fontSize: 12, color: 'var(--text-muted)' }
const th: React.CSSProperties = { textAlign: 'start', padding: '10px 12px', fontSize: 11.5, fontWeight: 600, color: 'var(--text-muted)', borderBottom: '1px solid var(--border)', whiteSpace: 'nowrap' }
const td: React.CSSProperties = { padding: '10px 12px', fontSize: 13, color: 'var(--text)', borderBottom: '1px solid var(--border)', verticalAlign: 'middle' }
const TONE = { danger: 'var(--destructive)', warning: 'var(--warning)', success: 'var(--success)', muted: 'var(--text-muted)' } as const
const CONF_TONE: Record<Confidence, string> = { none: 'var(--text-muted)', low: 'var(--warning)', medium: 'var(--brand)', high: 'var(--success)' }
const nf = (n: number) => new Intl.NumberFormat(intlLocale()).format(n)
const cnt = (n: number | null) => countText(n, intlLocale())
const day = (d: string) => fmtDate(dayOnly(d), { day: 'numeric', month: 'short' })
const PRODUCTS_SEARCH_FROM = 8

// ─── Stock settings: kept in this browser (localStorage), shared between tabs ──────────────────
const SETTINGS_EVENT = 'sellio-forecast-settings'
const subscribe = (cb: () => void) => {
  window.addEventListener('storage', cb)
  window.addEventListener(SETTINGS_EVENT, cb)
  return () => { window.removeEventListener('storage', cb); window.removeEventListener(SETTINGS_EVENT, cb) }
}
const readRaw = () => { try { return window.localStorage.getItem(SETTINGS_KEY) } catch { return null } }
function saveSettings(s: StockSettings) {
  try { window.localStorage.setItem(SETTINGS_KEY, writeSettings(s)) } catch { /* private mode: kept for this visit only */ }
  window.dispatchEvent(new Event(SETTINGS_EVENT))
}

// last: the last good answer, kept on screen (dimmed) while a new one comes, not a blank page.
type Result = { key: string; error: string | null; last: Forecast | null }

export default function ForecastPage() {
  const isMobile = useIsMobile()
  const raw = useSyncExternalStore(subscribe, readRaw, () => null)
  const settings = useMemo(() => readSettings(raw), [raw])
  const [horizon, setHorizon] = useState<Horizon>(30)
  const [nonce, setNonce] = useState(0)
  const [result, setResult] = useState<Result | null>(null)
  const key = `${forecastQuery(horizon, settings)}#${nonce}`

  useEffect(() => {
    const ctl = new AbortController()
    fetchForecast(horizon, settings, ctl.signal)
      .then((forecast) => setResult({ key, error: null, last: forecast }))
      .catch((e) => {
        if (ctl.signal.aborted) return
        const error = e instanceof Error && e.message ? e.message : tx('Échec du chargement')
        setResult((prev) => ({ key, error, last: prev?.last ?? null }))
      })
    return () => ctl.abort()
  }, [key, horizon, settings])

  const shown = result?.last ?? null
  const updating = !result || result.key !== key
  const error = result && result.key === key ? result.error : null
  const retry = useCallback(() => setNonce((n) => n + 1), [])

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      <PageHeader title={tx('Prévisions')} subtitle={tx('Ce que vos ventes et votre stock devraient donner dans les prochains jours, d’après vos commandes des 8 dernières semaines.')} />
      <div style={{ flex: 1, overflow: 'auto', padding: isMobile ? 16 : 24, display: 'flex', flexDirection: 'column', gap: 20 }}>
        {!shown && !error && <Spinner />}

        {error && (
          <div role="alert" style={{ ...card, padding: 24, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12, textAlign: 'center' }}>
            <AlertTriangle size={22} strokeWidth={1.8} color="var(--destructive)" />
            <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--text)' }}>{tx('Les prévisions n’ont pas pu être calculées')}</div>
            <div style={muted}>{error}</div>
            <button type="button" onClick={retry} style={btn}><RotateCw size={14} strokeWidth={1.8} />{tx('Réessayer')}</button>
          </div>
        )}

        {shown && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 20, opacity: updating ? 0.6 : 1, transition: 'opacity .15s' }} aria-busy={updating}>
            <Sales f={shown} horizon={horizon} onHorizon={setHorizon} isMobile={isMobile} />
            <StockSection f={shown} settings={settings} isMobile={isMobile} />
            <p style={{ ...muted, margin: 0 }}>
              {tx('Calculé le {0}. Ces chiffres sont des estimations : ils suivent le rythme de vos dernières semaines et ne prévoient pas une nouvelle pub, une promo ou une rupture chez votre fournisseur.', [fmtDateTime(shown.generatedAt, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })])}
            </p>
          </div>
        )}
      </div>
    </div>
  )
}

function Spinner() {
  return <div style={{ padding: 48, textAlign: 'center', color: 'var(--text-muted)' }}><Loader2 size={20} className="animate-spin" style={{ display: 'inline' }} aria-label={tx('Chargement')} /></div>
}

function Empty({ icon, title, text, action }: { icon: React.ReactNode; title: string; text: string; action?: React.ReactNode }) {
  return (
    <div style={{ ...card, padding: 32, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10, textAlign: 'center' }}>
      <span style={{ color: 'var(--text-muted)' }}>{icon}</span>
      <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--text)' }}>{title}</div>
      <div style={{ ...muted, fontSize: 13, maxWidth: 460, lineHeight: 1.5 }}>{text}</div>
      {action}
    </div>
  )
}

function SectionTitle({ title, hint, right }: { title: string; hint?: string; right?: React.ReactNode }) {
  return (
    <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
      <div>
        <h2 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: 'var(--text)' }}>{title}</h2>
        {hint && <p style={{ ...muted, margin: '3px 0 0', fontSize: 12.5 }}>{hint}</p>}
      </div>
      {right}
    </div>
  )
}

function Badge({ text, color }: { text: string; color: string }) {
  return (
    <span style={{ display: 'inline-block', padding: '3px 10px', borderRadius: 999, fontSize: 11, fontWeight: 600, whiteSpace: 'nowrap',
      background: `color-mix(in srgb, ${color} 14%, transparent)`, color }}>{text}</span>
  )
}

function Trend({ value }: { value: number | null }) {
  const t = trendText(value), tone = trendTone(value)
  if (t === null) return <span style={muted} title={tx('Pas de vente les 4 semaines d’avant')}>{tx('Nouveau')}</span>
  const color = tone === 'up' ? 'var(--success)' : tone === 'down' ? 'var(--destructive)' : 'var(--text-muted)'
  const Icon = tone === 'up' ? ArrowUpRight : tone === 'down' ? ArrowDownRight : Minus
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 2, color, fontWeight: 600, fontSize: 12.5, whiteSpace: 'nowrap' }}
      title={tx('4 dernières semaines comparées aux 4 d’avant')}>
      <Icon size={14} strokeWidth={2} aria-hidden />{t}
    </span>
  )
}

function Pace({ pace }: { pace: number }) {
  const p = paceParts(pace)
  if (p.kind === 'none') return <span style={muted}>—</span>
  if (p.kind === 'per_day') return <>{tx('{0} / jour', [new Intl.NumberFormat(intlLocale(), { maximumFractionDigits: 1 }).format(p.value)])}</>
  return <>{tx('1 tous les {0} jours', [p.days])}</>
}

// ─── Sales ─────────────────────────────────────────────────────────────────────────────────────

function Sales({ f, horizon, onHorizon, isMobile }: { f: Forecast; horizon: Horizon; onHorizon: (h: Horizon) => void; isMobile: boolean }) {
  const [q, setQ] = useState('')
  const products = useMemo(() => {
    const s = q.trim().toLowerCase()
    return s ? f.products.filter((p) => p.name.toLowerCase().includes(s)) : f.products
  }, [f.products, q])
  const h = f.params.horizon

  const toggle = (
    <div role="radiogroup" aria-label={tx('Période de prévision')} style={{ display: 'inline-flex', padding: 3, borderRadius: 10, border: '1px solid var(--border)', background: 'var(--bg)' }}>
      {HORIZONS.map((v) => (
        <button key={v} type="button" role="radio" aria-checked={horizon === v} onClick={() => onHorizon(v)}
          style={{ ...btn, height: 28, border: 'none', borderRadius: 8, padding: '0 12px',
            background: horizon === v ? 'var(--brand)' : 'transparent', color: horizon === v ? '#fff' : 'var(--text)' }}>
          {tx('{0} prochains jours', [v])}
        </button>
      ))}
    </div>
  )

  if (f.confidence === 'none' && f.products.length === 0) {
    return (
      <section style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <SectionTitle title={tx('Ventes attendues')} />
        <Empty icon={<TrendingUp size={22} strokeWidth={1.8} />} title={tx('Pas encore de commandes à prévoir')}
          text={tx('Les prévisions partent de vos commandes des 8 dernières semaines. Dès vos premières commandes, cette page montre ce qui devrait suivre.')} />
      </section>
    )
  }

  const rateLine = f.rates.confirmation === null && f.rates.delivery === null
    ? tx('Pas encore assez de commandes confirmées ou livrées pour calculer vos taux : les confirmées, livrées et l’encaissement restent vides au lieu d’être inventés.')
    : tx('Vos taux des 8 dernières semaines : confirmation {0}, livraison {1}.', [pctText(f.rates.confirmation), pctText(f.rates.delivery)])

  const tiles: Array<{ label: string; value: string; hint?: string }> = [
    { label: tx('Commandes attendues'), value: cnt(f.totals.orders), hint: tx('{0} articles', [cnt(f.totals.units)]) },
    { label: tx('Confirmées'), value: cnt(f.totals.confirmed) },
    { label: tx('Livrées'), value: cnt(f.totals.delivered) },
    { label: tx('Encaissement attendu'), value: f.totals.cash === null ? '—' : fmtDh(f.totals.cash), hint: tx('payé par les clients à la livraison') },
  ]

  return (
    <section style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <SectionTitle title={tx('Ventes attendues')} hint={tx('Toutes vos sources de commandes, sur les {0} prochains jours.', [h])} right={toggle} />

      {f.confidence === 'low' && (
        <div role="note" style={{ ...card, padding: '10px 14px', display: 'flex', gap: 10, alignItems: 'flex-start', borderColor: 'color-mix(in srgb, var(--warning) 40%, var(--border))' }}>
          <Info size={16} strokeWidth={1.8} color="var(--warning)" style={{ flexShrink: 0, marginTop: 1 }} />
          <span style={{ fontSize: 12.5, color: 'var(--text)', lineHeight: 1.5 }}>
            {tx('Seulement {0} commandes ces 4 dernières semaines : prenez ces chiffres comme un ordre de grandeur.', [nf(f.basis.orders28)])}
          </span>
        </div>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: isMobile ? 'repeat(2, minmax(0, 1fr))' : 'repeat(4, minmax(0, 1fr))', gap: 12 }}>
        {tiles.map((t) => (
          <div key={t.label} style={{ ...card, padding: 14 }}>
            <div style={muted}>{t.label}</div>
            <div style={{ fontSize: 22, fontWeight: 700, color: 'var(--text)', marginTop: 4 }}>{t.value}</div>
            {t.hint && <div style={{ ...muted, marginTop: 2 }}>{t.hint}</div>}
          </div>
        ))}
      </div>

      <div style={{ ...muted, fontSize: 12.5, display: 'flex', flexWrap: 'wrap', gap: '4px 14px', alignItems: 'center' }}>
        <span>{tx('{0} commandes ces 4 dernières semaines', [nf(f.basis.orders28)])} <Trend value={f.basis.trend} /></span>
        <span>{rateLine}</span>
        <span>{tx('Fiabilité')} : <span style={{ color: CONF_TONE[f.confidence], fontWeight: 600 }} title={tx(CONFIDENCE_HINT[f.confidence])}>{tx(CONFIDENCE_LABEL[f.confidence])}</span></span>
      </div>

      <div style={{ ...card, overflow: 'hidden' }}>
        <div style={{ padding: '12px 14px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap', borderBottom: '1px solid var(--border)' }}>
          <div style={{ fontSize: 13.5, fontWeight: 700, color: 'var(--text)' }}>{tx('Par produit')}</div>
          {f.products.length > PRODUCTS_SEARCH_FROM && (
            <label style={{ position: 'relative', display: 'inline-flex', alignItems: 'center' }}>
              <Search size={14} strokeWidth={1.8} style={{ position: 'absolute', insetInlineStart: 10, color: 'var(--text-muted)' }} aria-hidden />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={tx('Rechercher un produit')} aria-label={tx('Rechercher un produit')}
                style={{ ...input, height: 32, paddingInlineStart: 30, width: isMobile ? '100%' : 220 }} />
            </label>
          )}
        </div>
        {products.length === 0
          ? <div style={{ padding: 20, textAlign: 'center', ...muted }}>{tx('Aucun produit ne correspond')}</div>
          : isMobile
            ? <div>{products.map((p) => <ProductCard key={p.name} p={p} />)}</div>
            : (
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                  <thead>
                    <tr>
                      <th style={th}>{tx('Produit')}</th>
                      <th style={th}>{tx('Rythme actuel')}</th>
                      <th style={th}>{tx('Tendance')}</th>
                      <th style={{ ...th, textAlign: 'end' }}>{tx('Commandes')}</th>
                      <th style={{ ...th, textAlign: 'end' }}>{tx('Livrées')}</th>
                      <th style={{ ...th, textAlign: 'end' }}>{tx('Encaissement')}</th>
                      <th style={th}>{tx('Fiabilité')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {products.map((p) => (
                      <tr key={p.name}>
                        <td style={{ ...td, fontWeight: 600, maxWidth: 280 }}>
                          <div style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={p.name}>{p.name}</div>
                          <div style={{ ...muted, fontWeight: 400 }}>{tx('{0} articles en 4 semaines', [nf(p.units28)])}</div>
                        </td>
                        <td style={td}><Pace pace={p.pace} /></td>
                        <td style={td}><Trend value={p.trend} /></td>
                        <td style={{ ...td, textAlign: 'end' }}>{cnt(p.expected.orders)}</td>
                        <td style={{ ...td, textAlign: 'end' }} title={rateTitle(p)}>{cnt(p.expected.delivered)}</td>
                        <td style={{ ...td, textAlign: 'end', fontWeight: 600 }}>{p.expected.cash === null ? '—' : fmtDh(p.expected.cash)}</td>
                        <td style={td}><Badge text={tx(CONFIDENCE_LABEL[p.confidence])} color={CONF_TONE[p.confidence]} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
      </div>
    </section>
  )
}

function rateTitle(p: ProductForecast): string {
  if (p.ratesFrom === null) return tx('Pas encore assez de commandes pour un taux')
  const rates = tx('Confirmation {0}, livraison {1}', [pctText(p.confirmation), pctText(p.delivery)])
  return p.ratesFrom === 'product' ? rates : `${rates} (${tx('taux de votre boutique : moins de 10 commandes pour ce produit')})`
}

function ProductCard({ p }: { p: ProductForecast }) {
  return (
    <div style={{ padding: '12px 14px', borderBottom: '1px solid var(--border)', display: 'flex', flexDirection: 'column', gap: 6 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'flex-start' }}>
        <div style={{ fontSize: 13.5, fontWeight: 600, color: 'var(--text)', minWidth: 0, overflowWrap: 'anywhere' }}>{p.name}</div>
        <Badge text={tx(CONFIDENCE_LABEL[p.confidence])} color={CONF_TONE[p.confidence]} />
      </div>
      <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', ...muted }}>
        <span><Pace pace={p.pace} /></span>
        <Trend value={p.trend} />
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 8, fontSize: 12.5 }}>
        <div><div style={muted}>{tx('Commandes')}</div><div style={{ fontWeight: 600 }}>{cnt(p.expected.orders)}</div></div>
        <div title={rateTitle(p)}><div style={muted}>{tx('Livrées')}</div><div style={{ fontWeight: 600 }}>{cnt(p.expected.delivered)}</div></div>
        <div><div style={muted}>{tx('Encaissement')}</div><div style={{ fontWeight: 600 }}>{p.expected.cash === null ? '—' : fmtDh(p.expected.cash)}</div></div>
      </div>
    </div>
  )
}

// ─── Stock ─────────────────────────────────────────────────────────────────────────────────────

function StockSection({ f, settings, isMobile }: { f: Forecast; settings: StockSettings; isMobile: boolean }) {
  // Essentiel merchants have no Sellio store: « Voir ma boutique » opens their connected store.
  const { state: billingState } = useBilling()
  const { mode } = useStoreMode(billingState)
  const [filter, setFilter] = useState<StockFilter>('all')
  const [q, setQ] = useState('')

  if (!f.stock) {
    return (
      <section style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <SectionTitle title={tx('Stock : quand commander')} />
        <Empty icon={<Store size={22} strokeWidth={1.8} />} title={tx('Le stock se suit sur votre boutique Sellio')}
          text={tx('Sellio connaît le stock des produits de votre boutique Sellio. Pour YouCan ou Shopify, le stock reste géré sur leur plateforme.')}
          action={<Link href={storeHref(mode)} style={{ ...primary, textDecoration: 'none' }}>{tx('Voir ma boutique')}</Link>} />
      </section>
    )
  }

  const s = f.stock
  const items = s.items.filter((i) => matchesStockFilter(i.status, filter)
    && (!q.trim() || `${i.productName} ${i.variant ?? ''} ${i.sku ?? ''}`.toLowerCase().includes(q.trim().toLowerCase())))
  const toOrder = s.items.filter((i) => i.toOrder > 0)

  function downloadList() {
    const csv = orderListCsv(s.items, [tx('Produit'), tx('Variante'), tx('Référence'), tx('Stock'), tx('Quantité à commander'), tx('Commander avant le')])
    const url = URL.createObjectURL(new Blob([`﻿${csv}`], { type: 'text/csv;charset=utf-8' }))
    const a = document.createElement('a')
    a.href = url
    a.download = `${tx('commande-fournisseur')}-${f.today}.csv`
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  return (
    <section style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <SectionTitle title={tx('Stock : quand commander')}
        hint={tx('Boutique Sellio : le stock baisse à chaque commande confirmée. Rythme = articles confirmés par jour ces dernières semaines.')}
        right={toOrder.length > 0 ? <button type="button" onClick={downloadList} style={btn}><Download size={14} strokeWidth={1.8} />{tx('Liste à commander (CSV)')}</button> : undefined} />

      <StockSettingsBar settings={settings} />

      {s.items.length === 0
        ? <Empty icon={<PackageSearch size={22} strokeWidth={1.8} />} title={tx('Aucun article en vente')} text={tx('Ajoutez des produits à votre boutique Sellio pour suivre leur stock ici.')}
            action={<Link href={storeHref(mode)} style={{ ...primary, textDecoration: 'none' }}>{tx('Voir ma boutique')}</Link>} />
        : (
          <div style={{ ...card, overflow: 'hidden' }}>
            <div style={{ padding: '12px 14px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap', borderBottom: '1px solid var(--border)' }}>
              <div role="tablist" aria-label={tx('Filtrer le stock')} style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                {STOCK_FILTERS.map((k) => {
                  const n = countFor(s.summary, k)
                  const on = filter === k
                  return (
                    <button key={k} type="button" role="tab" aria-selected={on} onClick={() => setFilter(k)}
                      style={{ ...btn, height: 30, padding: '0 10px', fontSize: 12, background: on ? 'var(--text)' : 'transparent', color: on ? 'var(--bg)' : 'var(--text)',
                        borderColor: on ? 'var(--text)' : k === 'urgent' && n > 0 ? TONE.danger : 'var(--border)' }}>
                      {tx(STOCK_FILTER_LABEL[k])} <span style={{ opacity: 0.75 }}>{nf(n)}</span>
                    </button>
                  )
                })}
              </div>
              {s.items.length > PRODUCTS_SEARCH_FROM && (
                <label style={{ position: 'relative', display: 'inline-flex', alignItems: 'center' }}>
                  <Search size={14} strokeWidth={1.8} style={{ position: 'absolute', insetInlineStart: 10, color: 'var(--text-muted)' }} aria-hidden />
                  <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={tx('Rechercher un article')} aria-label={tx('Rechercher un article')}
                    style={{ ...input, height: 32, paddingInlineStart: 30, width: isMobile ? '100%' : 220 }} />
                </label>
              )}
            </div>
            {items.length === 0
              ? <div style={{ padding: 20, textAlign: 'center', ...muted }}>{filter === 'urgent' && !q.trim() ? tx('Rien à commander pour l’instant') : tx('Aucun article ne correspond')}</div>
              : isMobile
                ? <div>{items.map((i) => <StockCard key={i.variantId} i={i} today={f.today} lead={f.params.leadDays} />)}</div>
                : (
                  <div style={{ overflowX: 'auto' }}>
                    <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                      <thead>
                        <tr>
                          <th style={th}>{tx('Article')}</th>
                          <th style={{ ...th, textAlign: 'end' }}>{tx('Stock')}</th>
                          <th style={th}>{tx('Rythme')}</th>
                          <th style={th}>{tx('Rupture prévue')}</th>
                          <th style={th}>{tx('Commander avant le')}</th>
                          <th style={{ ...th, textAlign: 'end' }}>{tx('À commander')}</th>
                          <th style={th}>{tx('Statut')}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {items.map((i) => (
                          <tr key={i.variantId}>
                            <td style={{ ...td, maxWidth: 280 }}>
                              <Link href={`/stock?variant=${encodeURIComponent(i.variantId)}`} style={{ color: 'var(--text)', textDecoration: 'none', fontWeight: 600 }} title={tx('Ouvrir dans Stock')}>
                                <div style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{i.productName}</div>
                              </Link>
                              {(i.variant || i.sku) && <div style={muted}>{[i.variant, i.sku].filter(Boolean).join(' · ')}</div>}
                            </td>
                            <td style={{ ...td, textAlign: 'end', fontWeight: 600 }}>{nf(i.stock)}</td>
                            <td style={td}><Pace pace={i.pace} /></td>
                            <td style={td}><Stockout i={i} /></td>
                            <td style={td}><OrderBy i={i} today={f.today} lead={f.params.leadDays} /></td>
                            <td style={{ ...td, textAlign: 'end', fontWeight: 700 }}>{i.toOrder > 0 ? nf(i.toOrder) : '—'}</td>
                            <td style={td}><Badge text={tx(STOCK_LABEL[i.status])} color={TONE[STOCK_TONE[i.status]]} /></td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
          </div>
        )}
      <p style={{ ...muted, margin: 0 }}>
        {tx('« À commander » couvre le délai du fournisseur plus {0} jours de ventes, moins ce qui reste en stock.', [settings.coverDays])}
      </p>
    </section>
  )
}

function Stockout({ i }: { i: StockForecast }) {
  if (i.status === 'out') return <span style={{ color: TONE.danger, fontWeight: 600 }}>{tx('Déjà en rupture')}</span>
  if (i.stockoutOn === null || i.daysLeft === null) return <span style={muted}>—</span>
  const left = daysLeftWhole(i.daysLeft)!
  return (
    <span>
      {day(i.stockoutOn)}
      <span style={{ ...muted, display: 'block' }}>{left === 0 ? tx('aujourd’hui ou demain') : tx('dans {0} jours', [left])}</span>
    </span>
  )
}

function OrderBy({ i, today, lead }: { i: StockForecast; today: string; lead: number }) {
  if (i.orderBy === null) return <span style={muted}>—</span>
  const late = i.status === 'out' || i.status === 'order_now' || daysBetween(today, i.orderBy) <= 0
  return (
    <span style={{ color: late ? TONE.danger : 'var(--text)', fontWeight: late ? 600 : 400 }}>
      {late ? tx('Maintenant') : day(i.orderBy)}
      {late && lead > 0 && i.status !== 'out' && <span style={{ ...muted, display: 'block', fontWeight: 400 }}>{tx('le fournisseur met {0} jours', [lead])}</span>}
    </span>
  )
}

function StockCard({ i, today, lead }: { i: StockForecast; today: string; lead: number }) {
  return (
    <div style={{ padding: '12px 14px', borderBottom: '1px solid var(--border)', display: 'flex', flexDirection: 'column', gap: 6 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'flex-start' }}>
        <Link href={`/stock?variant=${encodeURIComponent(i.variantId)}`} style={{ color: 'var(--text)', textDecoration: 'none', minWidth: 0 }}>
          <div style={{ fontSize: 13.5, fontWeight: 600, overflowWrap: 'anywhere' }}>{i.productName}</div>
          {(i.variant || i.sku) && <div style={muted}>{[i.variant, i.sku].filter(Boolean).join(' · ')}</div>}
        </Link>
        <Badge text={tx(STOCK_LABEL[i.status])} color={TONE[STOCK_TONE[i.status]]} />
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 8, fontSize: 12.5 }}>
        <div><div style={muted}>{tx('Stock')}</div><div style={{ fontWeight: 600 }}>{nf(i.stock)} · <span style={{ fontWeight: 400 }}><Pace pace={i.pace} /></span></div></div>
        <div><div style={muted}>{tx('Rupture prévue')}</div><Stockout i={i} /></div>
        <div><div style={muted}>{tx('Commander avant le')}</div><OrderBy i={i} today={today} lead={lead} /></div>
        <div><div style={muted}>{tx('À commander')}</div><div style={{ fontWeight: 700 }}>{i.toOrder > 0 ? nf(i.toOrder) : '—'}</div></div>
      </div>
    </div>
  )
}

function StockSettingsBar({ settings }: { settings: StockSettings }) {
  // A typed value is kept as text until it is valid; a valid one is saved at once (the page recalculates).
  const [leadText, setLeadText] = useState<string | null>(null)
  const [coverText, setCoverText] = useState<string | null>(null)
  const leadBad = leadText !== null && parseLead(leadText) === null
  const coverBad = coverText !== null && parseCover(coverText) === null

  function onLead(v: string) {
    setLeadText(v)
    const n = parseLead(v)
    if (n !== null && n !== settings.leadDays) saveSettings({ ...settings, leadDays: n })
  }
  function onCover(v: string) {
    setCoverText(v)
    const n = parseCover(v)
    if (n !== null && n !== settings.coverDays) saveSettings({ ...settings, coverDays: n })
  }

  const field = (label: string, value: string, onChange: (v: string) => void, bad: boolean, max: number, min: number, hint: string, id: string) => (
    <label htmlFor={id} style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12.5, color: 'var(--text)', fontWeight: 600 }}>
      {label}
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
        <input id={id} inputMode="numeric" value={value} onChange={(e) => onChange(e.target.value.replace(/[^\d]/g, '').slice(0, 3))}
          aria-invalid={bad} aria-describedby={`${id}-hint`}
          style={{ ...input, width: 72, borderColor: bad ? 'var(--destructive)' : 'var(--border)' }} />
        <span style={{ ...muted, fontWeight: 400 }}>{tx('jours')}</span>
      </span>
      <span id={`${id}-hint`} style={{ ...muted, fontWeight: 400, color: bad ? 'var(--destructive)' : 'var(--text-muted)' }}>
        {bad ? tx('Entre {0} et {1} jours', [min, max]) : hint}
      </span>
    </label>
  )

  return (
    <div style={{ ...card, padding: 14, display: 'flex', gap: 20, flexWrap: 'wrap', alignItems: 'flex-start' }}>
      {field(tx('Délai du fournisseur'), leadText ?? String(settings.leadDays), onLead, leadBad, LEAD_MAX, 0, tx('Entre votre commande et l’arrivée du stock'), 'forecast-lead')}
      {field(tx('Stock à prévoir pour'), coverText ?? String(settings.coverDays), onCover, coverBad, COVER_MAX, 1, tx('Jours de ventes couverts par chaque commande'), 'forecast-cover')}
      <span style={{ ...muted, alignSelf: 'center', maxWidth: 280, lineHeight: 1.5 }}>{tx('Ces réglages restent sur cet appareil.')}</span>
    </div>
  )
}
