'use client'

// « Ma boutique » for Essentiel merchants (they sell on their own YouCan / Shopify / WooCommerce store; the Sellio
// store pages are hidden for them, lib/store-mode.ts). One card per connected store: name, address, connection,
// the platform's own info (currency, plan…), Sellio's orders from that store (7 / 30 days, statuses, top
// products) and the products as the platform lists them. Read-only: changes are made on the platform itself.
// API: /api/connected-store (sellio/apps/api/src/modules/connected-store). Rules and shapes: lib/connected-store.ts.
import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import {
  AlertTriangle, ExternalLink, ImageOff, Info, Loader2, Package, PlugZap, RotateCw, Search, Settings2, ShoppingBag, Store,
} from 'lucide-react'
import PageHeader from '@/components/layout/PageHeader'
import BrandLogo from '@/components/common/BrandLogo'
import { connectedStoreApi } from '@/lib/connected-store-api'
import {
  PLATFORM_NAME, PRODUCT_STATUS_LABEL, bucketRows, connectionBadge, filterProducts, pickTab, priceText, reasonText,
  stockBadge, storeTitle, type LiveStore, type OrderStats, type Overview, type Platform, type StoreCard, type StoreProduct,
} from '@/lib/connected-store'
import { fmtDh } from '@/lib/storefront'
import { fmtDate, fmtDateTime } from '@/lib/tz'
import { tx, intlLocale } from '@/lib/i18n'
import { useIsMobile } from '@/hooks/useIsMobile'

const card: React.CSSProperties = { background: 'var(--card)', border: '1px solid var(--border)', borderRadius: 14 }
const btn: React.CSSProperties = { display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6, height: 34, padding: '0 14px', borderRadius: 10, border: '1px solid var(--border)', background: 'transparent', color: 'var(--text)', fontSize: 12.5, fontWeight: 600, cursor: 'pointer', whiteSpace: 'nowrap', textDecoration: 'none' }
const primary: React.CSSProperties = { ...btn, background: 'var(--brand)', borderColor: 'var(--brand)', color: '#fff' }
const muted: React.CSSProperties = { fontSize: 12, color: 'var(--text-muted)' }
const nf = (n: number) => new Intl.NumberFormat(intlLocale()).format(n)
const pct = (n: number | null) => (n === null ? '—' : `${new Intl.NumberFormat(intlLocale(), { maximumFractionDigits: 1 }).format(n)} %`)
const TONE: Record<'ok' | 'warning' | 'danger' | 'muted', { bg: string; fg: string }> = {
  ok: { bg: 'var(--status-delivered-bg)', fg: 'var(--status-delivered-fg)' },
  warning: { bg: 'var(--status-pending-bg)', fg: 'var(--status-pending-fg)' },
  danger: { bg: 'color-mix(in srgb, var(--destructive) 12%, transparent)', fg: 'var(--destructive)' },
  muted: { bg: 'var(--separator)', fg: 'var(--text-muted)' },
}

type Load = { state: 'loading' } | { state: 'error'; message: string } | { state: 'ready'; data: Overview }
type LiveLoad = { state: 'loading' } | { state: 'error' } | { state: 'ready'; live: LiveStore }

export default function MyStorePage() {
  const isMobile = useIsMobile()
  const [load, setLoad] = useState<Load>({ state: 'loading' })
  const [tab, setTab] = useState<Platform | null>(null)

  const fetchOverview = useCallback(() => connectedStoreApi.overview()
    .then((data) => setLoad({ state: 'ready', data }))
    .catch((e) => setLoad({ state: 'error', message: e instanceof Error && e.message ? e.message : tx('Échec du chargement') })), [])

  useEffect(() => { void fetchOverview() }, [fetchOverview])

  const stores = load.state === 'ready' ? load.data.stores : []
  const current = pickTab(stores, tab)
  const store = stores.find((s) => s.platform === current) ?? null

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      <PageHeader title={tx('Ma boutique')} subtitle={tx('Votre site connecté à Sellio : ses infos, ses produits et les commandes qu’il vous envoie.')} />
      <div style={{ flex: 1, overflow: 'auto', padding: isMobile ? 16 : 24, display: 'flex', flexDirection: 'column', gap: 20 }}>
        {load.state === 'loading' && <PageSkeleton />}

        {load.state === 'error' && (
          <div role="alert" style={{ ...card, padding: 24, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12, textAlign: 'center' }}>
            <AlertTriangle size={22} strokeWidth={1.8} color="var(--destructive)" />
            <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--text)' }}>{tx('Votre boutique n’a pas pu être chargée')}</div>
            <div style={muted}>{load.message}</div>
            <button type="button" onClick={() => { setLoad({ state: 'loading' }); void fetchOverview() }} style={btn}><RotateCw size={14} strokeWidth={1.8} />{tx('Réessayer')}</button>
          </div>
        )}

        {load.state === 'ready' && stores.length === 0 && <NoStore unlinked={load.data.unlinked} />}

        {load.state === 'ready' && stores.length > 1 && (
          <div role="tablist" aria-label={tx('Vos boutiques')} style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {stores.map((s) => {
              const active = s.platform === current
              return (
                <button key={s.platform} type="button" role="tab" aria-selected={active} onClick={() => setTab(s.platform)}
                  style={{ ...btn, height: 40, borderRadius: 999, borderColor: active ? 'var(--brand)' : 'var(--border)', background: active ? 'color-mix(in srgb, var(--brand) 8%, transparent)' : 'transparent', color: active ? 'var(--brand)' : 'var(--text)' }}>
                  <BrandLogo id={s.platform} name={PLATFORM_NAME[s.platform]} kind="ecommerce" size={22} />
                  {storeTitle(s)}
                </button>
              )
            })}
          </div>
        )}

        {store && <StoreView key={store.platform} store={store} isMobile={isMobile} />}

        {load.state === 'ready' && stores.length > 0 && load.data.unlinked.map((u) => <UnlinkedCard key={u.platform} platform={u.platform} orders={u.orders} />)}
      </div>
    </div>
  )
}

// ─── One connected store ───────────────────────────────────────────────────────────────────────

function StoreView({ store, isMobile }: { store: StoreCard; isMobile: boolean }) {
  const [live, setLive] = useState<LiveLoad>({ state: 'loading' })
  const [refreshing, setRefreshing] = useState(false)

  const fetchLive = useCallback((refresh: boolean) => connectedStoreApi.live(store.platform, refresh)
    .then((l) => setLive({ state: 'ready', live: l }))
    .catch(() => setLive((cur) => (cur.state === 'ready' ? cur : { state: 'error' }))), [store.platform])

  useEffect(() => { void fetchLive(false) }, [fetchLive])

  async function refresh() {
    setRefreshing(true)
    try { await fetchLive(true) } finally { setRefreshing(false) }
  }

  const l = live.state === 'ready' ? live.live : null
  const shop = l?.shop.ok ? l.shop.data : null
  const liveReason = l && !l.shop.ok ? l.shop.reason : l && !l.products.ok ? l.products.reason : null
  const reconnect = store.needsReconnect || liveReason === 'reconnect'

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      <StoreHeader store={store} live={live} refreshing={refreshing} onRefresh={refresh} isMobile={isMobile} />

      {reconnect && (
        <div role="alert" style={{ ...card, padding: '14px 16px', display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap', borderColor: 'color-mix(in srgb, var(--destructive) 40%, var(--border))', background: 'color-mix(in srgb, var(--destructive) 5%, var(--card))' }}>
          <PlugZap size={18} strokeWidth={1.8} color="var(--destructive)" style={{ flexShrink: 0 }} />
          <div style={{ flex: '1 1 240px', fontSize: 13, color: 'var(--text)', lineHeight: 1.5 }}>
            <strong>{tx('Reconnectez votre boutique')}</strong>
            <div style={muted}>{tx('Sans accès, les nouvelles commandes de {0} n’arrivent plus dans Sellio.', [PLATFORM_NAME[store.platform]])}</div>
          </div>
          <Link href="/integrations" style={primary}>{tx('Reconnecter')}</Link>
        </div>
      )}

      <OrdersSection orders={store.orders} platform={store.platform} />

      <ProductsSection store={store} live={live} currencyFallback={shop?.currency ?? null} />

      <p style={{ ...muted, display: 'flex', gap: 6, alignItems: 'flex-start', margin: 0, lineHeight: 1.5 }}>
        <Info size={13} strokeWidth={1.8} style={{ flexShrink: 0, marginTop: 2 }} />
        <span>{tx('Les commandes et les montants viennent des commandes reçues par Sellio (hors commandes test et supprimées). Les infos et les produits viennent de {0} et se mettent à jour toutes les 10 minutes. Pour modifier un produit, faites-le sur {0}.', [PLATFORM_NAME[store.platform]])}</span>
      </p>
    </div>
  )
}

function StoreHeader({ store, live, refreshing, onRefresh, isMobile }: {
  store: StoreCard; live: LiveLoad; refreshing: boolean; onRefresh: () => void; isMobile: boolean
}) {
  const l = live.state === 'ready' ? live.live : null
  const shop = l?.shop.ok ? l.shop.data : null
  const badge = connectionBadge(store, l && !l.shop.ok ? l.shop.reason : l && !l.products.ok ? l.products.reason : null)
  const url = shop?.url ?? store.url
  const domain = shop?.domain ?? store.domain
  const facts: Array<{ label: string; value: string }> = []
  if (shop?.currency) facts.push({ label: tx('Devise'), value: shop.currency === 'MAD' ? tx('Dirham marocain (MAD)') : shop.currency })
  if (shop?.plan) facts.push({ label: tx('Forfait {0}', [PLATFORM_NAME[store.platform]]), value: shop.plan })
  if (shop?.active === false) facts.push({ label: tx('État de la boutique'), value: tx('Fermée') })
  if (store.connectedAt) facts.push({ label: tx('Connectée depuis le'), value: fmtDate(store.connectedAt, { day: 'numeric', month: 'long', year: 'numeric' }) })
  facts.push({ label: tx('Dernière commande reçue'), value: store.orders.lastOrderAt ? fmtDateTime(store.orders.lastOrderAt, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : tx('Aucune pour le moment') })

  return (
    <section style={{ ...card, padding: isMobile ? 16 : 20, display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div style={{ display: 'flex', gap: 14, alignItems: 'center', flexWrap: 'wrap' }}>
        {shop?.logo
          ? <span style={{ width: 52, height: 52, borderRadius: 12, border: '1px solid var(--border)', overflow: 'hidden', background: '#fff', flexShrink: 0, display: 'grid', placeItems: 'center' }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={shop.logo} alt="" style={{ width: '100%', height: '100%', objectFit: 'contain' }} />
            </span>
          : <BrandLogo id={store.platform} name={PLATFORM_NAME[store.platform]} kind="ecommerce" size={52} />}
        <div style={{ flex: '1 1 220px', minWidth: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <h2 style={{ margin: 0, fontSize: 18, fontWeight: 700, color: 'var(--text)', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {live.state === 'loading' && !store.name ? <Bar w={160} h={20} /> : storeTitle(store, shop)}
            </h2>
            <span style={{ fontSize: 11.5, fontWeight: 700, padding: '3px 9px', borderRadius: 999, background: TONE[badge.tone].bg, color: TONE[badge.tone].fg }}>{tx(badge.text)}</span>
          </div>
          <div style={{ ...muted, marginTop: 4, display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
            <BrandLogo id={store.platform} name={PLATFORM_NAME[store.platform]} kind="ecommerce" size={16} />
            <span>{PLATFORM_NAME[store.platform]}</span>
            {domain && <><span aria-hidden>·</span><span dir="ltr" style={{ overflowWrap: 'anywhere' }}>{domain}</span></>}
          </div>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {url && (
            <a href={url} target="_blank" rel="noopener noreferrer" style={primary}>
              <ExternalLink size={14} strokeWidth={1.8} />{tx('Ouvrir la boutique')}
            </a>
          )}
          <Link href="/integrations" style={btn}><Settings2 size={14} strokeWidth={1.8} />{tx('Gérer la connexion')}</Link>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 12, paddingTop: 14, borderTop: '1px solid var(--separator)' }}>
        {facts.map((f) => (
          <div key={f.label}>
            <div style={muted}>{f.label}</div>
            <div style={{ fontSize: 13.5, fontWeight: 600, color: 'var(--text)', marginTop: 3 }}>{f.value}</div>
          </div>
        ))}
        {live.state === 'loading' && <div><Bar w={70} h={11} /><div style={{ marginTop: 6 }}><Bar w={110} h={14} /></div></div>}
      </div>

      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
        <span style={muted}>
          {l ? tx('Infos de {0} mises à jour le {1}', [PLATFORM_NAME[store.platform], fmtDateTime(l.fetchedAt, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })])
            : live.state === 'error' ? tx('Les infos de la boutique n’ont pas pu être chargées.') : tx('Lecture de votre boutique…')}
        </span>
        <button type="button" onClick={onRefresh} disabled={refreshing || live.state === 'loading'} style={{ ...btn, height: 30, opacity: refreshing ? 0.7 : 1 }}>
          {refreshing ? <Loader2 size={13} className="animate-spin" /> : <RotateCw size={13} strokeWidth={1.8} />}{tx('Actualiser')}
        </button>
      </div>
    </section>
  )
}

// ─── Orders from the store (Sellio's own data) ─────────────────────────────────────────────────

function OrdersSection({ orders, platform }: { orders: OrderStats; platform: Platform }) {
  const [days, setDays] = useState<7 | 30>(30)
  const f = days === 7 ? orders.d7 : orders.d30
  const { total, rows } = bucketRows(orders.statuses)
  const tiles = [
    { label: tx('Commandes reçues'), value: nf(f.received), hint: tx('de {0}', [PLATFORM_NAME[platform]]) },
    { label: tx('Confirmées'), value: nf(f.confirmed), hint: tx('Taux : {0}', [pct(f.confirmationRate)]) },
    { label: tx('Livrées'), value: nf(f.delivered), hint: tx('Taux de livraison : {0}', [pct(f.deliveryRate)]) },
    { label: tx('Encaissé'), value: fmtDh(f.revenue), hint: tx('Commandes livrées'), color: 'var(--status-delivered-fg)' },
  ]
  return (
    <section style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
        <h3 style={{ margin: 0, fontSize: 15, fontWeight: 700, color: 'var(--text)' }}>{tx('Commandes de la boutique')}</h3>
        <div role="tablist" aria-label={tx('Période')} style={{ display: 'inline-flex', padding: 3, borderRadius: 10, border: '1px solid var(--border)', background: 'var(--card)' }}>
          {([7, 30] as const).map((d) => (
            <button key={d} type="button" role="tab" aria-selected={days === d} onClick={() => setDays(d)}
              style={{ height: 28, padding: '0 12px', border: 'none', borderRadius: 8, fontSize: 12.5, fontWeight: 600, cursor: 'pointer', background: days === d ? 'var(--brand)' : 'transparent', color: days === d ? '#fff' : 'var(--text-muted)' }}>
              {tx('{0} jours', [d])}
            </button>
          ))}
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: 12 }}>
        {tiles.map((t) => (
          <div key={t.label} style={{ ...card, padding: 14 }}>
            <div style={muted}>{t.label}</div>
            <div style={{ fontSize: 22, fontWeight: 700, color: t.color ?? 'var(--text)', marginTop: 4 }} dir="ltr">{t.value}</div>
            <div style={{ ...muted, fontSize: 11.5, marginTop: 2 }}>{t.hint}</div>
          </div>
        ))}
      </div>

      {orders.d30.received === 0 ? (
        <div style={{ ...card, padding: 18, display: 'flex', gap: 12, alignItems: 'center' }}>
          <Package size={18} strokeWidth={1.8} color="var(--text-muted)" style={{ flexShrink: 0 }} />
          <div style={{ fontSize: 13, color: 'var(--text)', lineHeight: 1.5 }}>
            {tx('Aucune commande reçue de cette boutique ces 30 derniers jours.')}
            <div style={muted}>{tx('Chaque nouvelle commande passée sur votre site arrive ici et part en confirmation WhatsApp.')}</div>
          </div>
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 12 }}>
          <div style={{ ...card, padding: 16, display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
              <span style={{ fontSize: 13, fontWeight: 650, color: 'var(--text)' }}>{tx('Où en sont les commandes')}</span>
              <span style={muted}>{tx('{0} sur 30 jours', [nf(total)])}</span>
            </div>
            <div aria-hidden style={{ display: 'flex', height: 10, borderRadius: 999, overflow: 'hidden', background: 'var(--separator)' }}>
              {rows.map((r) => <span key={r.key} style={{ width: `${r.pct}%`, background: r.color }} />)}
            </div>
            <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(130px, 1fr))', gap: 8 }}>
              {rows.map((r) => (
                <li key={r.key} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12.5, color: 'var(--text)' }}>
                  <span aria-hidden style={{ width: 9, height: 9, borderRadius: 3, background: r.color, flexShrink: 0 }} />
                  <span style={{ flex: 1 }}>{tx(r.label)}</span>
                  <strong dir="ltr">{nf(r.n)}</strong>
                </li>
              ))}
            </ul>
            <Link href="/orders" style={{ ...btn, alignSelf: 'flex-start', height: 30 }}>{tx('Voir les commandes')}</Link>
          </div>

          <div style={{ ...card, padding: 16, display: 'flex', flexDirection: 'column', gap: 10 }}>
            <span style={{ fontSize: 13, fontWeight: 650, color: 'var(--text)' }}>{tx('Produits les plus vendus (30 jours)')}</span>
            {orders.topProducts.length === 0 ? <span style={muted}>{tx('Pas encore de produit dans ces commandes.')}</span> : (
              <ol style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: 8 }}>
                {orders.topProducts.map((p, i) => (
                  <li key={p.name} style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <span style={{ width: 22, height: 22, borderRadius: 7, background: 'var(--separator)', fontSize: 11.5, fontWeight: 700, color: 'var(--text-muted)', display: 'grid', placeItems: 'center', flexShrink: 0 }}>{i + 1}</span>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--text)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{p.name}</div>
                      <div style={muted}>{tx('{0} commandes · {1} livrées', [nf(p.orders), nf(p.delivered)])}</div>
                    </div>
                    <strong style={{ fontSize: 13, color: 'var(--text)' }} dir="ltr">{fmtDh(p.revenue)}</strong>
                  </li>
                ))}
              </ol>
            )}
          </div>
        </div>
      )}
    </section>
  )
}

// ─── Products (the platform's own list) ───────────────────────────────────────────────────────

function ProductsSection({ store, live, currencyFallback }: { store: StoreCard; live: LiveLoad; currencyFallback: string | null }) {
  const [q, setQ] = useState('')
  const l = live.state === 'ready' ? live.live : null
  const products = l?.products.ok ? l.products.data : null
  const items = products ? filterProducts(products.items, q) : []

  return (
    <section style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
        <h3 style={{ margin: 0, fontSize: 15, fontWeight: 700, color: 'var(--text)' }}>
          {tx('Produits')}
          {products && typeof products.total === 'number' && <span style={{ ...muted, fontWeight: 500, fontSize: 13 }}> · {tx('{0} sur {1}', [nf(products.total), PLATFORM_NAME[store.platform]])}</span>}
        </h3>
        {products && products.items.length > 6 && (
          <div style={{ position: 'relative', flex: '0 1 280px' }}>
            <Search size={14} strokeWidth={1.8} color="var(--text-muted)" style={{ position: 'absolute', insetInlineStart: 11, top: 11 }} />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={tx('Rechercher un produit')} aria-label={tx('Rechercher un produit')}
              style={{ width: '100%', height: 36, padding: '0 12px', paddingInlineStart: 32, borderRadius: 10, border: '1px solid var(--border)', background: 'var(--bg)', color: 'var(--text)', fontSize: 13, outline: 'none', boxSizing: 'border-box' }} />
          </div>
        )}
      </div>

      {live.state === 'loading' && <ProductsSkeleton />}

      {live.state === 'error' && <Notice icon={<AlertTriangle size={18} strokeWidth={1.8} color="var(--warning)" />} text={tx('Les produits n’ont pas pu être chargés.')} />}

      {l && !l.products.ok && (
        <Notice icon={<Info size={18} strokeWidth={1.8} color="var(--text-muted)" />} text={tx(reasonText(l.products.reason, 'products', store.platform))}
          action={store.url ? <a href={store.url} target="_blank" rel="noopener noreferrer" style={btn}><ExternalLink size={13} strokeWidth={1.8} />{tx('Voir sur {0}', [PLATFORM_NAME[store.platform]])}</a> : undefined} />
      )}

      {products && products.items.length === 0 && <Notice icon={<ShoppingBag size={18} strokeWidth={1.8} color="var(--text-muted)" />} text={tx('Aucun produit sur votre boutique {0} pour le moment.', [PLATFORM_NAME[store.platform]])} />}

      {products && products.items.length > 0 && items.length === 0 && <Notice icon={<Search size={18} strokeWidth={1.8} color="var(--text-muted)" />} text={tx('Aucun produit ne correspond à « {0} ».', [q.trim()])} />}

      {items.length > 0 && (
        <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 250px), 1fr))', gap: 12 }}>
          {items.map((p) => <ProductTile key={p.id} p={p} currencyFallback={currencyFallback} />)}
        </ul>
      )}

      {products && typeof products.total === 'number' && products.total > products.items.length && (
        <span style={muted}>{tx('{0} produits affichés ici. Retrouvez-les tous sur {1}.', [nf(products.items.length), PLATFORM_NAME[store.platform]])}</span>
      )}
    </section>
  )
}

function ProductTile({ p, currencyFallback }: { p: StoreProduct; currencyFallback: string | null }) {
  const [broken, setBroken] = useState(false)
  const stock = stockBadge(p)
  const price = priceText({ ...p, currency: p.currency ?? currencyFallback }, intlLocale())
  const off = p.status && p.status !== 'active'
  return (
    <li style={{ ...card, overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
      <div style={{ aspectRatio: '4 / 3', background: 'var(--separator)', display: 'grid', placeItems: 'center', position: 'relative' }}>
        {p.image && !broken
          // eslint-disable-next-line @next/next/no-img-element
          ? <img src={p.image} alt="" loading="lazy" onError={() => setBroken(true)} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
          : <ImageOff size={22} strokeWidth={1.6} color="var(--text-tertiary)" aria-hidden />}
        {off && p.status && (
          <span style={{ position: 'absolute', top: 8, insetInlineStart: 8, fontSize: 11, fontWeight: 700, padding: '3px 8px', borderRadius: 999, background: 'var(--card)', color: 'var(--text-muted)', border: '1px solid var(--border)' }}>
            {tx(PRODUCT_STATUS_LABEL[p.status])}
          </span>
        )}
      </div>
      <div style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 6, flex: 1 }}>
        <div title={p.name} style={{ fontSize: 13.5, fontWeight: 600, color: 'var(--text)', lineHeight: 1.35, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{p.name}</div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          {price && <strong style={{ fontSize: 14, color: 'var(--text)' }} dir="ltr">{price}</strong>}
          {stock && <span style={{ fontSize: 11.5, fontWeight: 650, padding: '2px 8px', borderRadius: 999, background: TONE[stock.tone].bg, color: TONE[stock.tone].fg }}>{tx(stock.text, stock.vars)}</span>}
        </div>
        {typeof p.variants === 'number' && p.variants > 1 && <span style={muted}>{tx('{0} variantes', [nf(p.variants)])}</span>}
        {(p.url || p.adminUrl) && (
          <div style={{ display: 'flex', gap: 12, marginTop: 'auto', paddingTop: 6 }}>
            {p.url && <a href={p.url} target="_blank" rel="noopener noreferrer" style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--brand)', textDecoration: 'none', display: 'inline-flex', gap: 4, alignItems: 'center' }}>{tx('Voir')}<ExternalLink size={12} strokeWidth={1.8} /></a>}
            {p.adminUrl && <a href={p.adminUrl} target="_blank" rel="noopener noreferrer" style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--text-muted)', textDecoration: 'none', display: 'inline-flex', gap: 4, alignItems: 'center' }}>{tx('Modifier')}<ExternalLink size={12} strokeWidth={1.8} /></a>}
          </div>
        )}
      </div>
    </li>
  )
}

// ─── Empty, unlinked, skeletons ───────────────────────────────────────────────────────────────

function NoStore({ unlinked }: { unlinked: Overview['unlinked'] }) {
  return (
    <>
      <div style={{ ...card, padding: 28, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 14, textAlign: 'center' }}>
        <div style={{ display: 'flex', gap: 10 }}>
          {(['youcan', 'shopify', 'woocommerce'] as const).map((p) => <BrandLogo key={p} id={p} name={PLATFORM_NAME[p]} kind="ecommerce" size={40} />)}
        </div>
        <div style={{ fontSize: 16, fontWeight: 700, color: 'var(--text)' }}>{tx('Connectez votre boutique')}</div>
        <p style={{ ...muted, fontSize: 13, maxWidth: 460, margin: 0, lineHeight: 1.55 }}>
          {tx('Reliez votre site YouCan, Shopify ou WooCommerce à Sellio : ses commandes partent en confirmation WhatsApp, et ses infos, ses produits et ses chiffres s’affichent ici.')}
        </p>
        <Link href="/integrations" style={primary}><Store size={14} strokeWidth={1.8} />{tx('Connecter ma boutique')}</Link>
      </div>
      {unlinked.map((u) => <UnlinkedCard key={u.platform} platform={u.platform} orders={u.orders} />)}
    </>
  )
}

function UnlinkedCard({ platform, orders }: { platform: Platform; orders: OrderStats }) {
  return (
    <div style={{ ...card, padding: 16, display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
      <BrandLogo id={platform} name={PLATFORM_NAME[platform]} kind="ecommerce" size={36} />
      <div style={{ flex: '1 1 240px', fontSize: 13, color: 'var(--text)', lineHeight: 1.5 }}>
        <strong>{tx('{0} commandes reçues de {1} ces 30 derniers jours', [nf(orders.d30.received), PLATFORM_NAME[platform]])}</strong>
        <div style={muted}>{tx('Cette boutique n’est pas connectée ici : connectez-la pour voir ses infos et ses produits.')}</div>
      </div>
      <Link href="/integrations" style={btn}>{tx('Connecter')}</Link>
    </div>
  )
}

function Notice({ icon, text, action }: { icon: React.ReactNode; text: string; action?: React.ReactNode }) {
  return (
    <div style={{ ...card, padding: 16, display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
      <span style={{ flexShrink: 0, display: 'inline-flex' }}>{icon}</span>
      <span style={{ flex: '1 1 240px', fontSize: 13, color: 'var(--text)', lineHeight: 1.5 }}>{text}</span>
      {action}
    </div>
  )
}

function Bar({ w, h }: { w: number | string; h: number }) {
  return <span aria-hidden style={{ display: 'inline-block', width: w, maxWidth: '100%', height: h, borderRadius: 6, background: 'var(--separator)', animation: 'admin-pulse 1.4s ease-in-out infinite' }} />
}

function ProductsSkeleton() {
  return (
    <div role="status" aria-label={tx('Chargement…')} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 250px), 1fr))', gap: 12 }}>
      {Array.from({ length: 4 }, (_, i) => (
        <div key={i} style={{ ...card, overflow: 'hidden' }}>
          <div style={{ aspectRatio: '4 / 3', background: 'var(--separator)', animation: 'admin-pulse 1.4s ease-in-out infinite' }} />
          <div style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 8 }}><Bar w="80%" h={13} /><Bar w="40%" h={13} /></div>
        </div>
      ))}
    </div>
  )
}

function PageSkeleton() {
  return (
    <div role="status" aria-label={tx('Chargement…')} style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      <div style={{ ...card, padding: 20, display: 'flex', gap: 14, alignItems: 'center' }}>
        <span style={{ width: 52, height: 52, borderRadius: 12, background: 'var(--separator)', animation: 'admin-pulse 1.4s ease-in-out infinite' }} />
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 8 }}><Bar w={200} h={18} /><Bar w={140} h={12} /></div>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: 12 }}>
        {Array.from({ length: 4 }, (_, i) => <div key={i} style={{ ...card, padding: 14, display: 'flex', flexDirection: 'column', gap: 8 }}><Bar w={90} h={11} /><Bar w={60} h={22} /></div>)}
      </div>
      <ProductsSkeleton />
    </div>
  )
}
