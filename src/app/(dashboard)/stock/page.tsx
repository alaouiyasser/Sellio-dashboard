'use client'

// Stock of the Sellio store: what is left of each variant, alerts threshold, manual adjustments and history.
// API: /api/store/stock* (sellio/apps/api/src/modules/store-builder/stock.service.ts). Rules: lib/stock.ts.
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { toast } from 'sonner'
import { AlertTriangle, Boxes, History, Info, Loader2, PackageX, RotateCw, Search, SlidersHorizontal, Store, X } from 'lucide-react'
import PageHeader from '@/components/layout/PageHeader'
import { storeApi, StoreApiError } from '@/lib/store-api'
import { fmtDh } from '@/lib/storefront'
import { fmtDateTime } from '@/lib/tz'
import { tx, intlLocale } from '@/lib/i18n'
import { useIsMobile } from '@/hooks/useIsMobile'
import {
  ADJUST_MODES, ADJUST_REASONS, ADJUST_REASON_LABEL, DEFAULT_REASON, DEFAULT_THRESHOLD, LEVEL_LABEL, MODE_HINT, MODE_LABEL,
  ADJUST_ERROR, NOTE_MAX, QTY_LABEL, REASON_LABEL, THRESHOLD_MAX, checkAdjust, matchesSearch, parseQty, signed, stockLevel,
  type AdjustMode, type AdjustReason, type Inventory, type InventoryItem, type Movement, type StockLevel,
} from '@/lib/stock'

const card: React.CSSProperties = { background: 'var(--card)', border: '1px solid var(--border)', borderRadius: 14 }
const input: React.CSSProperties = { height: 36, padding: '0 12px', borderRadius: 10, border: '1px solid var(--border)', background: 'var(--bg)', color: 'var(--text)', fontSize: 13, outline: 'none' }
const btn: React.CSSProperties = { display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6, height: 34, padding: '0 14px', borderRadius: 10, border: '1px solid var(--border)', background: 'transparent', color: 'var(--text)', fontSize: 12.5, fontWeight: 600, cursor: 'pointer', whiteSpace: 'nowrap' }
const primary: React.CSSProperties = { ...btn, background: 'var(--brand)', borderColor: 'var(--brand)', color: '#fff' }
const muted: React.CSSProperties = { fontSize: 12, color: 'var(--text-muted)' }
const TONE: Record<StockLevel, string> = { ok: 'var(--success)', low: 'var(--warning)', out: 'var(--destructive)' }
const nf = (n: number) => new Intl.NumberFormat(intlLocale()).format(n)
const itemName = (i: { productName: string | null; variant: string | null }) =>
  i.variant ? `${i.productName ?? tx('Produit supprimé')} (${i.variant})` : (i.productName ?? tx('Produit supprimé'))

type Load = { state: 'loading' } | { state: 'error'; message: string } | { state: 'no-store' } | { state: 'ready'; inv: Inventory }

export default function StockPage() {
  return <Suspense fallback={<Spinner />}><StockView /></Suspense>
}

function Spinner() {
  return <div style={{ padding: 48, textAlign: 'center', color: 'var(--text-muted)' }}><Loader2 size={20} className="animate-spin" style={{ display: 'inline' }} aria-label={tx('Chargement')} /></div>
}

function LevelBadge({ level }: { level: StockLevel }) {
  return (
    <span style={{ display: 'inline-block', padding: '3px 10px', borderRadius: 999, fontSize: 11, fontWeight: 600, whiteSpace: 'nowrap',
      background: `color-mix(in srgb, ${TONE[level]} 14%, transparent)`, color: TONE[level] }}>{tx(LEVEL_LABEL[level])}</span>
  )
}

async function fetchInventory(): Promise<Load> {
  try {
    return { state: 'ready', inv: await storeApi.stock() }
  } catch (e) {
    if (e instanceof StoreApiError && e.status === 404) return { state: 'no-store' }
    return { state: 'error', message: e instanceof Error && e.message ? e.message : tx('Échec du chargement') }
  }
}

function StockView() {
  const focusVariant = useSearchParams().get('variant')
  const isMobile = useIsMobile()
  const [load, setLoad] = useState<Load>({ state: 'loading' })
  const [tab, setTab] = useState<'inventory' | 'history'>('inventory')
  const [q, setQ] = useState('')
  const [filter, setFilter] = useState<'all' | 'out' | 'low'>('all')
  const [adjusting, setAdjusting] = useState<InventoryItem | null>(null)
  const [historyOf, setHistoryOf] = useState<InventoryItem | null>(null)
  const [historyKey, setHistoryKey] = useState(0)
  const focused = useRef(false)

  // background: keep the page as it is and only toast a failure.
  const refresh = useCallback(({ background = false } = {}) => fetchInventory().then((l) => {
    if (background && l.state === 'error') toast.error(l.message)
    else setLoad(l)
  }), [])
  useEffect(() => { fetchInventory().then(setLoad) }, [])

  // ?variant=… (link of a stock alert): show that line, then scroll to it once.
  const inv = load.state === 'ready' ? load.inv : null
  useEffect(() => {
    if (!inv || !focusVariant || focused.current) return
    focused.current = true
    if (!inv.items.some((i) => i.variantId === focusVariant)) return
    requestAnimationFrame(() => document.getElementById(`stock-${focusVariant}`)?.scrollIntoView({ block: 'center', behavior: 'smooth' }))
  }, [inv, focusVariant])

  const items = useMemo(() => (inv?.items ?? []).filter((i) => (filter === 'all' || i.level === filter) && matchesSearch(i, q)), [inv, filter, q])

  function applied(variantId: string, stock: number) {
    // The line changes at once; the totals are re-read from the API.
    setLoad((l) => l.state !== 'ready' ? l : { ...l, inv: { ...l.inv, items: l.inv.items.map((i) => i.variantId === variantId ? { ...i, stock, level: stockLevel(stock, l.inv.threshold) } : i) } })
    setHistoryKey((k) => k + 1)
    refresh({ background: true })
  }

  function openHistory(i: InventoryItem) { setHistoryOf(i); setTab('history') }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      <PageHeader title={tx('Stock')} subtitle={tx('Ce qui reste de chaque article de votre boutique Sellio, et chaque mouvement.')} />
      <div style={{ flex: 1, overflow: 'auto', padding: isMobile ? 16 : 24, display: 'flex', flexDirection: 'column', gap: 20 }}>
        {load.state === 'loading' && <Spinner />}

        {load.state === 'error' && (
          <div role="alert" style={{ ...card, padding: 24, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12, textAlign: 'center' }}>
            <AlertTriangle size={22} strokeWidth={1.8} color="var(--destructive)" />
            <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--text)' }}>{tx('Le stock n’a pas pu être chargé')}</div>
            <div style={muted}>{load.message}</div>
            <button type="button" onClick={() => { setLoad({ state: 'loading' }); refresh() }} style={btn}><RotateCw size={14} strokeWidth={1.8} />{tx('Réessayer')}</button>
          </div>
        )}

        {load.state === 'no-store' && (
          <Empty icon={<Store size={22} strokeWidth={1.8} />} title={tx('Pas encore de boutique Sellio')}
            text={tx('Le stock se gère sur les produits de votre boutique Sellio. Créez-la pour commencer.')}
            action={<Link href="/store" style={{ ...primary, textDecoration: 'none' }}>{tx('Créer ma boutique')}</Link>} />
        )}

        {inv && (
          <>
            {!inv.historyReady && (
              <div role="status" style={{ ...card, padding: '12px 14px', display: 'flex', gap: 10, alignItems: 'flex-start', borderColor: 'color-mix(in srgb, var(--brand) 35%, var(--border))' }}>
                <Info size={16} strokeWidth={1.8} color="var(--brand)" style={{ flexShrink: 0, marginTop: 1 }} />
                <span style={{ fontSize: 13, color: 'var(--text)', lineHeight: 1.5 }}>{tx('L’historique des mouvements et les alertes de stock arrivent très bientôt. Vous pouvez déjà ajuster votre stock ici.')}</span>
              </div>
            )}

            <Summary inv={inv} onFilter={(f) => { setTab('inventory'); setFilter(f) }} />
            <ThresholdCard key={String(inv.threshold)} threshold={inv.threshold} ready={inv.historyReady}
              onSaved={(t) => setLoad((l) => l.state !== 'ready' ? l : { ...l, inv: { ...l.inv, threshold: t, items: l.inv.items.map((i) => ({ ...i, level: stockLevel(i.stock, t) })), summary: { ...l.inv.summary, low: l.inv.items.filter((i) => stockLevel(i.stock, t) === 'low').length } } })} />

            <div role="tablist" aria-label={tx('Stock')} style={{ display: 'flex', gap: 4, borderBottom: '1px solid var(--border)' }}>
              {([['inventory', tx('Inventaire'), Boxes], ['history', tx('Historique'), History]] as const).map(([id, label, Icon]) => (
                <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => setTab(id)}
                  style={{ ...btn, border: 'none', borderRadius: 0, height: 38, borderBottom: `2px solid ${tab === id ? 'var(--brand)' : 'transparent'}`, color: tab === id ? 'var(--brand)' : 'var(--text-muted)' }}>
                  <Icon size={15} strokeWidth={1.8} />{label}
                </button>
              ))}
            </div>

            {tab === 'inventory' && (inv.items.length === 0 ? (
              <Empty icon={<PackageX size={22} strokeWidth={1.8} />} title={tx('Aucun produit en vente')}
                text={tx('Ajoutez des produits à votre boutique : leur stock apparaîtra ici.')}
                action={<Link href="/store" style={{ ...primary, textDecoration: 'none' }}>{tx('Ajouter un produit')}</Link>} />
            ) : (
              <section style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                  <div style={{ position: 'relative', flex: '1 1 220px', maxWidth: 360 }}>
                    <Search size={14} strokeWidth={1.8} color="var(--text-muted)" style={{ position: 'absolute', insetInlineStart: 11, top: 11 }} />
                    <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={tx('Produit, variante ou SKU')} aria-label={tx('Rechercher')}
                      style={{ ...input, width: '100%', paddingInlineStart: 32 }} />
                  </div>
                  {([['all', tx('Tous'), inv.summary.variants], ['out', tx('Rupture'), inv.summary.out], ['low', tx('Stock faible'), inv.summary.low]] as const).map(([id, label, n]) => (
                    <button key={id} type="button" aria-pressed={filter === id} onClick={() => setFilter(id)}
                      style={{ ...btn, height: 32, borderRadius: 999, ...(filter === id && { background: 'color-mix(in srgb, var(--brand) 12%, transparent)', borderColor: 'var(--brand)', color: 'var(--brand)' }) }}>
                      {label} <span style={{ opacity: 0.75 }}>{nf(n)}</span>
                    </button>
                  ))}
                </div>
                <div style={{ ...card, overflow: 'hidden' }}>
                  {items.length === 0 ? (
                    <div style={{ padding: 28, textAlign: 'center', ...muted, fontSize: 13 }}>
                      {filter === 'out' && !q ? tx('Aucun article en rupture.') : filter === 'low' && !q ? tx('Aucun article en stock faible.') : tx('Aucun article ne correspond à votre recherche.')}
                    </div>
                  ) : items.map((i) => (
                    <InventoryRow key={i.variantId} item={i} highlight={i.variantId === focusVariant} isMobile={isMobile}
                      onAdjust={() => setAdjusting(i)} onHistory={inv.historyReady ? () => openHistory(i) : undefined} />
                  ))}
                </div>
              </section>
            ))}

            {tab === 'history' && (
              <HistoryList key={`${historyOf?.variantId ?? 'all'}-${historyKey}`} ready={inv.historyReady} variant={historyOf}
                onClearVariant={() => setHistoryOf(null)} />
            )}
          </>
        )}
      </div>

      {adjusting && <AdjustDialog item={adjusting} onClose={() => setAdjusting(null)}
        onDone={(stock) => { applied(adjusting.variantId, stock); setAdjusting(null) }}
        onStale={() => { setAdjusting(null); refresh({ background: true }) }} />}
    </div>
  )
}

function Empty({ icon, title, text, action }: { icon: React.ReactNode; title: string; text: string; action?: React.ReactNode }) {
  return (
    <div style={{ ...card, padding: 32, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10, textAlign: 'center' }}>
      <span style={{ color: 'var(--text-muted)' }}>{icon}</span>
      <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--text)' }}>{title}</div>
      <div style={{ ...muted, fontSize: 13, maxWidth: 420, lineHeight: 1.5 }}>{text}</div>
      {action}
    </div>
  )
}

function Summary({ inv, onFilter }: { inv: Inventory; onFilter: (f: 'out' | 'low') => void }) {
  const s = inv.summary
  const tiles: Array<{ label: string; value: string; color?: string; filter?: 'out' | 'low'; hint?: string }> = [
    { label: tx('Variantes en vente'), value: nf(s.variants) },
    { label: tx('En rupture'), value: nf(s.out), color: s.out ? TONE.out : undefined, filter: s.out ? 'out' : undefined },
    { label: tx('Stock faible'), value: inv.threshold === null ? '-' : nf(s.low), color: s.low ? TONE.low : undefined, filter: s.low ? 'low' : undefined },
    { label: tx('Pièces en stock'), value: nf(s.units) },
    { label: tx('Valeur du stock'), value: fmtDh(s.value), hint: tx('Au prix de vente') },
  ]
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 12 }}>
      {tiles.map((t) => {
        const body = (
          <>
            <div style={{ ...muted, fontWeight: 600 }}>{t.label}</div>
            <div style={{ fontSize: 22, fontWeight: 700, color: t.color ?? 'var(--text)', marginTop: 4 }} dir="ltr">{t.value}</div>
            {t.hint && <div style={{ ...muted, fontSize: 11, marginTop: 2 }}>{t.hint}</div>}
          </>
        )
        return t.filter ? (
          <button key={t.label} type="button" onClick={() => onFilter(t.filter!)} title={tx('Voir ces articles')}
            style={{ ...card, padding: 14, textAlign: 'start', cursor: 'pointer', font: 'inherit' }}>{body}</button>
        ) : <div key={t.label} style={{ ...card, padding: 14 }}>{body}</div>
      })}
    </div>
  )
}

function ThresholdCard({ threshold, ready, onSaved }: { threshold: number | null; ready: boolean; onSaved: (t: number | null) => void }) {
  const [on, setOn] = useState(threshold !== null)
  const [value, setValue] = useState(String(threshold ?? DEFAULT_THRESHOLD))
  const [saving, setSaving] = useState(false)
  const n = parseQty(value)
  const invalid = on && (n === null || n > THRESHOLD_MAX)
  const next = on ? n : null
  const changed = !invalid && next !== threshold

  async function save() {
    if (!changed || saving) return
    setSaving(true)
    try {
      const t = await storeApi.setStockThreshold(next)
      onSaved(t)
      toast.success(t === null ? tx('Alertes de stock désactivées') : t === 0 ? tx('Vous serez alerté à chaque rupture') : tx('Alerte quand il reste {0} pièce(s) ou moins', [t]))
    } catch (e) {
      toast.error(e instanceof Error && e.message ? e.message : tx('Échec de l’enregistrement'))
    } finally { setSaving(false) }
  }

  return (
    <div style={{ ...card, padding: 16, display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 14, fontWeight: 700, color: 'var(--text)' }}>
        <SlidersHorizontal size={16} strokeWidth={1.8} />{tx('Alertes de stock')}
      </div>
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center', fontSize: 13, color: 'var(--text)' }}>
        <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, cursor: ready ? 'pointer' : 'default' }}>
          <input type="checkbox" checked={on} disabled={!ready} onChange={(e) => setOn(e.target.checked)} style={{ width: 16, height: 16, accentColor: 'var(--brand)' }} />
          {tx('M’alerter quand il reste')}
        </label>
        <input value={value} disabled={!on || !ready} onChange={(e) => setValue(e.target.value)} inputMode="numeric" dir="ltr"
          aria-label={tx('Seuil de stock faible')} aria-invalid={invalid}
          style={{ ...input, width: 76, textAlign: 'center', borderColor: invalid ? 'var(--destructive)' : 'var(--border)', opacity: on ? 1 : 0.5 }} />
        <span>{tx('pièces ou moins')}</span>
        <button type="button" onClick={save} disabled={!changed || saving || !ready} style={{ ...primary, opacity: !changed || saving || !ready ? 0.5 : 1, cursor: changed && ready ? 'pointer' : 'default' }}>
          {saving && <Loader2 size={14} strokeWidth={1.8} className="animate-spin" />}{tx('Enregistrer')}
        </button>
      </div>
      {invalid && <span role="alert" style={{ fontSize: 12, color: 'var(--destructive)' }}>{tx('Entrez un nombre entier entre 0 et {0}', [THRESHOLD_MAX])}</span>}
      <div style={{ ...muted, lineHeight: 1.5 }}>
        {!on
          ? tx('Aucune alerte de stock faible ni de rupture. Vous êtes toujours prévenu quand une commande confirmée dépasse le stock.')
          : n === 0
            ? tx('Vous êtes alerté quand un article tombe en rupture, et quand une commande confirmée dépasse le stock.')
            : tx('Vous êtes alerté (cloche et notification) quand un article passe sous ce seuil, tombe en rupture, ou quand une commande confirmée dépasse le stock.')}
      </div>
    </div>
  )
}

function Thumb({ src }: { src: string | null }) {
  return src
    // eslint-disable-next-line @next/next/no-img-element
    ? <img src={src} alt="" loading="lazy" style={{ width: 44, height: 44, borderRadius: 10, objectFit: 'cover', border: '1px solid var(--border)', flexShrink: 0 }} />
    : <span style={{ width: 44, height: 44, borderRadius: 10, border: '1px solid var(--border)', display: 'grid', placeItems: 'center', color: 'var(--text-muted)', flexShrink: 0 }}><Boxes size={18} strokeWidth={1.6} /></span>
}

function InventoryRow({ item: i, highlight, isMobile, onAdjust, onHistory }: {
  item: InventoryItem; highlight: boolean; isMobile: boolean; onAdjust: () => void; onHistory?: () => void
}) {
  return (
    <div id={`stock-${i.variantId}`} style={{
      display: 'flex', alignItems: 'center', gap: 12, padding: '12px 14px', borderBottom: '1px solid var(--border)', flexWrap: isMobile ? 'wrap' : 'nowrap',
      background: highlight ? 'color-mix(in srgb, var(--brand) 8%, transparent)' : undefined,
      boxShadow: highlight ? 'inset 3px 0 0 var(--brand)' : undefined,
    }}>
      <Thumb src={i.image} />
      <div style={{ flex: '1 1 180px', minWidth: 0 }}>
        <div style={{ fontSize: 13.5, fontWeight: 600, color: 'var(--text)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{i.productName}</div>
        <div style={{ ...muted, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          {[i.variant, i.sku && `SKU ${i.sku}`, fmtDh(i.price), i.productStatus === 'draft' ? tx('Brouillon') : null].filter(Boolean).join(' · ')}
        </div>
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginInlineStart: isMobile ? 56 : 0 }}>
        <LevelBadge level={i.level} />
        <div style={{ minWidth: 56, textAlign: 'end' }}>
          <div style={{ fontSize: 18, fontWeight: 700, color: i.level === 'ok' ? 'var(--text)' : TONE[i.level] }} dir="ltr">{nf(i.stock)}</div>
          <div style={{ ...muted, fontSize: 11 }}>{i.stock === 1 ? tx('pièce') : tx('pièces')}</div>
        </div>
      </div>
      <div style={{ display: 'flex', gap: 6, marginInlineStart: isMobile ? 'auto' : 0 }}>
        {onHistory && (
          <button type="button" onClick={onHistory} title={tx('Historique')} aria-label={tx('Historique de {0}', [itemName(i)])} style={{ ...btn, width: 34, padding: 0 }}>
            <History size={15} strokeWidth={1.8} />
          </button>
        )}
        <button type="button" onClick={onAdjust} aria-label={tx('Ajuster le stock de {0}', [itemName(i)])} style={btn}>{tx('Ajuster')}</button>
      </div>
    </div>
  )
}

function AdjustDialog({ item, onClose, onDone, onStale }: { item: InventoryItem; onClose: () => void; onDone: (stock: number) => void; onStale: () => void }) {
  const [mode, setMode] = useState<AdjustMode>('add')
  const [qty, setQty] = useState('')
  const [reason, setReason] = useState<AdjustReason>(DEFAULT_REASON.add)
  const [reasonTouched, setReasonTouched] = useState(false)
  const [note, setNote] = useState('')
  const [saving, setSaving] = useState(false)
  const [tried, setTried] = useState(false)
  const qtyRef = useRef<HTMLInputElement>(null)
  const check = checkAdjust(mode, qty, item.stock)
  // While typing, only real mistakes show; « empty » and « same » wait for a save attempt.
  const showError = !check.ok && (tried || (check.error !== 'empty' && check.error !== 'same'))

  useEffect(() => {
    qtyRef.current?.focus()
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape' && !saving) onClose() }
    document.addEventListener('keydown', esc)
    return () => document.removeEventListener('keydown', esc)
  }, [onClose, saving])

  function pickMode(m: AdjustMode) {
    setMode(m); setTried(false)
    if (!reasonTouched) setReason(DEFAULT_REASON[m])
    qtyRef.current?.focus()
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setTried(true)
    if (!check.ok || saving) return
    setSaving(true)
    try {
      const r = await storeApi.adjustStock(item.variantId, { mode, quantity: parseQty(qty)!, reason, note: note.trim() || null })
      toast.success(tx('Stock mis à jour : {0} → {1}', [item.stock, r.stock]))
      onDone(r.stock)
    } catch (err) {
      const msg = err instanceof Error && err.message ? err.message : tx('Échec de l’enregistrement')
      toast.error(msg)
      // The stock changed meanwhile (an order): show the new figure rather than a stale one.
      if (err instanceof StoreApiError && (err.status === 409 || err.status === 404 || /stock/i.test(msg))) onStale()
      setSaving(false)
    }
  }

  return (
    <div role="dialog" aria-modal="true" aria-labelledby="adjust-title" onClick={() => { if (!saving) onClose() }}
      style={{ position: 'fixed', inset: 0, zIndex: 60, background: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}>
      <form onSubmit={submit} onClick={(e) => e.stopPropagation()} style={{ ...card, maxWidth: 460, width: '100%', padding: 20, display: 'flex', flexDirection: 'column', gap: 14, maxHeight: '90vh', overflow: 'auto' }}>
        <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start' }}>
          <Thumb src={item.image} />
          <div style={{ flex: 1, minWidth: 0 }}>
            <div id="adjust-title" style={{ fontSize: 15, fontWeight: 700, color: 'var(--text)' }}>{tx('Ajuster le stock')}</div>
            <div style={{ ...muted, overflow: 'hidden', textOverflow: 'ellipsis' }}>{itemName(item)}</div>
          </div>
          <button type="button" onClick={onClose} disabled={saving} aria-label={tx('Fermer')} style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', padding: 2 }}><X size={18} /></button>
        </div>

        <div role="radiogroup" aria-label={tx('Type d’ajustement')} style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 6 }}>
          {ADJUST_MODES.map((m) => (
            <button key={m} type="button" role="radio" aria-checked={mode === m} onClick={() => pickMode(m)}
              style={{ ...btn, ...(mode === m && { background: 'color-mix(in srgb, var(--brand) 12%, transparent)', borderColor: 'var(--brand)', color: 'var(--brand)' }) }}>
              {tx(MODE_LABEL[m])}
            </button>
          ))}
        </div>
        <div style={{ ...muted, marginTop: -6 }}>{tx(MODE_HINT[mode])}</div>

        <div style={{ display: 'flex', gap: 12, alignItems: 'flex-end', flexWrap: 'wrap' }}>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 4, flex: '1 1 140px' }}>
            <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--text)' }}>{tx(QTY_LABEL[mode])}</span>
            <input ref={qtyRef} value={qty} onChange={(e) => setQty(e.target.value)} inputMode="numeric" dir="ltr" aria-invalid={showError}
              placeholder={mode === 'set' ? String(item.stock) : '0'}
              style={{ ...input, height: 40, fontSize: 15, borderColor: showError ? 'var(--destructive)' : 'var(--border)' }} />
          </label>
          <div aria-live="polite" style={{ flex: '1 1 140px', padding: '8px 12px', borderRadius: 10, background: 'var(--bg)', border: '1px solid var(--border)' }}>
            <div style={{ ...muted, fontSize: 11 }}>{tx('Stock')}</div>
            <div style={{ fontSize: 16, fontWeight: 700, color: 'var(--text)' }} dir="ltr">
              {nf(item.stock)}
              {check.ok && <> → <span style={{ color: check.next === 0 ? TONE.out : 'var(--brand)' }}>{nf(check.next)}</span> <span style={{ fontSize: 12, color: check.delta > 0 ? 'var(--success)' : 'var(--destructive)' }}>({signed(check.delta)})</span></>}
            </div>
          </div>
        </div>
        {showError && !check.ok && <span role="alert" style={{ fontSize: 12, color: 'var(--destructive)', marginTop: -6 }}>{tx(ADJUST_ERROR[check.error])}</span>}
        {check.ok && check.next === 0 && <span style={{ fontSize: 12, color: 'var(--warning)', marginTop: -6 }}>{tx('L’article passera en rupture : les clients ne pourront plus le commander.')}</span>}

        <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--text)' }}>{tx('Raison')}</span>
          <select value={reason} onChange={(e) => { setReason(e.target.value as AdjustReason); setReasonTouched(true) }} style={{ ...input, height: 38 }}>
            {ADJUST_REASONS.map((r) => <option key={r} value={r}>{tx(ADJUST_REASON_LABEL[r])}</option>)}
          </select>
        </label>
        <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--text)' }}>{tx('Note (optionnel)')}</span>
          <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={NOTE_MAX} placeholder={tx('Ex. : arrivage du fournisseur, 2 pièces abîmées')} style={input} />
        </label>

        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
          <button type="button" onClick={onClose} disabled={saving} style={btn}>{tx('Annuler')}</button>
          <button type="submit" disabled={saving || (tried && !check.ok)} style={{ ...primary, opacity: saving || !check.ok ? 0.6 : 1 }}>
            {saving && <Loader2 size={14} strokeWidth={1.8} className="animate-spin" />}{tx('Enregistrer')}
          </button>
        </div>
      </form>
    </div>
  )
}

function HistoryList({ ready, variant, onClearVariant }: { ready: boolean; variant: InventoryItem | null; onClearVariant: () => void }) {
  const [rows, setRows] = useState<Movement[] | null>(null)
  const [next, setNext] = useState<number | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [more, setMore] = useState(false)

  const fetchPage = useCallback(async (before?: number) => {
    const page = await storeApi.stockMovements({ variantId: variant?.variantId, before })
    return page
  }, [variant])

  useEffect(() => {
    if (!ready) return
    let live = true
    fetchPage().then((p) => { if (live) { setRows(p.movements); setNext(p.next) } })
      .catch((e) => { if (live) setError(e instanceof Error && e.message ? e.message : tx('Échec du chargement')) })
    return () => { live = false }
  }, [fetchPage, ready])

  async function loadMore() {
    if (!next || more) return
    setMore(true)
    try {
      const p = await fetchPage(next)
      setRows((r) => [...(r ?? []), ...p.movements]); setNext(p.next)
    } catch (e) { toast.error(e instanceof Error && e.message ? e.message : tx('Échec du chargement')) }
    finally { setMore(false) }
  }

  if (!ready) return <Empty icon={<History size={22} strokeWidth={1.8} />} title={tx('Historique bientôt disponible')} text={tx('Chaque entrée et sortie de stock sera listée ici, avec la commande qui l’a causée.')} />

  return (
    <section style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      {variant && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '4px 6px 4px 12px', borderRadius: 999, fontSize: 12.5, fontWeight: 600, background: 'color-mix(in srgb, var(--brand) 12%, transparent)', color: 'var(--brand)' }}>
            {itemName(variant)}
            <button type="button" onClick={onClearVariant} aria-label={tx('Voir tout l’historique')} style={{ display: 'grid', placeItems: 'center', width: 20, height: 20, borderRadius: 999, border: 'none', background: 'transparent', color: 'inherit', cursor: 'pointer' }}><X size={13} /></button>
          </span>
        </div>
      )}
      <div style={{ ...card, overflow: 'hidden' }}>
        {error ? (
          <div role="alert" style={{ padding: 24, textAlign: 'center', fontSize: 13, color: 'var(--destructive)' }}>{error}</div>
        ) : rows === null ? <Spinner /> : rows.length === 0 ? (
          <div style={{ padding: 28, textAlign: 'center', ...muted, fontSize: 13 }}>{tx('Aucun mouvement pour le moment.')}</div>
        ) : rows.map((m) => (
          <div key={m.id} style={{ display: 'flex', gap: 12, alignItems: 'center', padding: '11px 14px', borderBottom: '1px solid var(--border)', flexWrap: 'wrap' }}>
            <div style={{ flex: '1 1 220px', minWidth: 0 }}>
              {!variant && <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--text)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{itemName(m)}</div>}
              <div style={{ fontSize: 12.5, color: variant ? 'var(--text)' : 'var(--text-muted)', fontWeight: variant ? 600 : 400 }}>
                {tx(REASON_LABEL[m.reason] ?? 'Modifié sur la fiche produit')}
                {m.orderId && m.orderRef && <> · <Link href={`/orders/${m.orderId}`} style={{ color: 'var(--brand)', textDecoration: 'none' }} dir="ltr">#{m.orderRef}</Link></>}
              </div>
              {m.note && <div style={{ ...muted, fontStyle: 'italic', overflow: 'hidden', textOverflow: 'ellipsis' }}>{m.note}</div>}
              <div style={{ ...muted, fontSize: 11 }}>{fmtDateTime(m.createdAt, { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}</div>
            </div>
            <div style={{ textAlign: 'end' }}>
              <div style={{ fontSize: 15, fontWeight: 700, color: m.delta > 0 ? 'var(--success)' : 'var(--destructive)' }} dir="ltr">{signed(m.delta)}</div>
              <div style={{ ...muted, fontSize: 11 }}>{tx('Stock : {0}', [nf(m.stockAfter)])}</div>
            </div>
          </div>
        ))}
      </div>
      {next && (
        <button type="button" onClick={loadMore} disabled={more} style={{ ...btn, alignSelf: 'center' }}>
          {more && <Loader2 size={14} strokeWidth={1.8} className="animate-spin" />}{tx('Charger plus')}
        </button>
      )}
    </section>
  )
}
