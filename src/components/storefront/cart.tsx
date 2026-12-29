'use client'
// Cart (boutique / both) and the COD form shared by the cart and the landing pages.
// The cart lives in localStorage, one per store. Prices here are only shown to the buyer: the API
// prices the order again from the merchant's variants (priceStoreOrder) and answers the real total.
import OrderCelebration from './OrderCelebration'
import { SCENE_MS, orderAnimationOn } from '@/lib/order-scene'
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import { useRouter } from 'next/navigation'
import { Loader2, Minus, NotebookPen, Plus, ShoppingBag, TicketPercent, Trash2, Truck, X } from 'lucide-react'
import { toast } from 'sonner'
import { API_BASE } from '@/lib/auth-client'
import {
  ORDER_LIMITS, ORDER_NOTE_MAX, checkOrder, couponDiscount, deliveryRow, lineTotal, payableTotal,
  type BundleOffer, type OrderForm as OrderFormValues, type OrderLine, type ShippingQuote,
} from '@/lib/storefront'
import { Img, btnStyle, type Look } from './kit'
import { CITY_NOT_DELIVERED, CityField, EMPTY_CITY, useCityRule, type CityValue } from './CityField'
import { freeItemsLeft, freeShippingProgress, summaryKey, type OrderSummary } from '@/lib/store-extras'
import { packContents } from '@/lib/store-packs'
import { orderAttribution, productEvent, track } from '@/lib/meta-pixel'
import { couponToSend, normalizeCode, type QuoteCoupon } from '@/lib/coupons'
import { useCoupon } from './coupon'
import { tiktokAttribution, tiktokProps, ttTrack } from '@/lib/tiktok-pixel'
import { rich } from './lang'

export interface CartLine {
  /** productId: absent from carts saved before the Meta pixel (only used for its content_ids). */
  variantId: string; productId?: string; productSlug: string; name: string; variantLabel: string; unitPrice: number
  image: string | null; quantity: number; offers: BundleOffer[]
  /** A pack (lib/store-packs.ts): the variant of each article. Its variantId is then packLineKey(), not a real variant. */
  pack?: { id: string; choices: Record<string, string> }
}
/** What the order sends for a line of the cart. */
const toOrderLine = (x: CartLine): OrderLine => (x.pack ? { packId: x.pack.id, choices: x.pack.choices, quantity: x.quantity } : { variantId: x.variantId, quantity: x.quantity })

interface CartCtx {
  lines: CartLine[]; count: number; total: number
  add: (line: CartLine) => boolean; setQty: (variantId: string, q: number) => void; remove: (variantId: string) => void; clear: () => void
  open: boolean; setOpen: (v: boolean) => void
}
const Ctx = createContext<CartCtx | null>(null)
export const useCart = () => useContext(Ctx)

const keyOf = (slug: string) => `sellio-cart:${slug}`
const CHANGED = 'sellio-cart-change'
const isLine = (x: unknown): x is CartLine => {
  const o = x as Partial<CartLine> | null
  return !!o && typeof o.variantId === 'string' && typeof o.name === 'string' && Number.isFinite(Number(o.unitPrice)) && Number.isFinite(Number(o.quantity))
}
function parseCart(raw: string): CartLine[] {
  try {
    const v: unknown = JSON.parse(raw)
    return Array.isArray(v) ? v.filter(isLine).slice(0, ORDER_LIMITS.lines) : []
  } catch { return [] }
}
// The cart is read from localStorage (other tabs included) through useSyncExternalStore: the
// server and the first render see an empty cart, then the saved one.
const subscribe = (cb: () => void) => {
  window.addEventListener('storage', cb)
  window.addEventListener(CHANGED, cb)
  return () => { window.removeEventListener('storage', cb); window.removeEventListener(CHANGED, cb) }
}
const readRaw = (key: string) => { try { return localStorage.getItem(key) ?? '[]' } catch { return '[]' } }

export function CartProvider({ slug, enabled, children }: { slug: string; enabled: boolean; children: ReactNode }) {
  const key = keyOf(slug)
  const raw = useSyncExternalStore(subscribe, () => (enabled ? readRaw(key) : '[]'), () => '[]')
  const lines = useMemo(() => parseCart(raw), [raw])
  const [open, setOpen] = useState(false)
  const setLines = useCallback((next: (ls: CartLine[]) => CartLine[]) => {
    try { localStorage.setItem(key, JSON.stringify(next(parseCart(readRaw(key))))) } catch { /* private mode */ }
    window.dispatchEvent(new Event(CHANGED))
  }, [key])

  const add = useCallback((line: CartLine) => {
    const cur = lines.find((l) => l.variantId === line.variantId)
    if (!cur && lines.length >= ORDER_LIMITS.lines) return false
    if ((cur?.quantity ?? 0) + line.quantity > ORDER_LIMITS.quantity) return false
    setLines((ls) => ls.some((l) => l.variantId === line.variantId)
      ? ls.map((l) => (l.variantId === line.variantId ? { ...l, ...line, quantity: l.quantity + line.quantity } : l))
      : [...ls, line])
    return true
  }, [lines, setLines])
  const setQty = useCallback((variantId: string, q: number) =>
    setLines((ls) => ls.map((l) => (l.variantId === variantId ? { ...l, quantity: Math.max(1, Math.min(ORDER_LIMITS.quantity, Math.trunc(q))) } : l))), [setLines])
  const remove = useCallback((variantId: string) => setLines((ls) => ls.filter((l) => l.variantId !== variantId)), [setLines])
  const clear = useCallback(() => setLines(() => []), [setLines])

  const value = useMemo<CartCtx>(() => ({
    lines, open, setOpen, add, setQty, remove, clear,
    count: lines.reduce((n, l) => n + l.quantity, 0),
    total: lines.reduce((s, l) => s + lineTotal(l.unitPrice, l.quantity, l.offers), 0),
  }), [lines, open, add, setQty, remove, clear])
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export function CartButton({ l }: { l: Look }) {
  const cart = useCart()
  if (!cart) return null
  return (
    <button type="button" onClick={() => cart.setOpen(true)} aria-label={l.tr('Panier ({0})', [cart.count])}
      style={{ position: 'relative', background: 'none', border: 'none', color: 'inherit', cursor: 'pointer', padding: 8, display: 'grid', placeItems: 'center' }}>
      <ShoppingBag size={24} />
      {cart.count > 0 && (
        <span style={{ position: 'absolute', top: 0, insetInlineEnd: 0, minWidth: 18, height: 18, borderRadius: 999, background: l.c.button, color: l.s.onButton, fontSize: 11, fontWeight: 800, display: 'grid', placeItems: 'center', padding: '0 4px', border: `2px solid ${l.c.background}` }}>{cart.count}</span>
      )}
    </button>
  )
}

/** Side drawer: lines, quantities, then the COD form for the whole cart. */
export function CartDrawer({ l, preview }: { l: Look; preview: boolean }) {
  const cart = useCart()
  useEffect(() => {
    if (!cart?.open) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') cart.setOpen(false) }
    window.addEventListener('keydown', onKey)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { window.removeEventListener('keydown', onKey); document.body.style.overflow = prev }
  }, [cart, cart?.open])
  if (!cart || !cart.open) return null
  const { c, s } = l
  return (
    // flex-end: the drawer comes from the inline end (the right in French and English, the left in Arabic).
    <div role="dialog" aria-modal="true" aria-label={l.tr('Votre panier')} style={{ position: 'fixed', inset: 0, zIndex: 50, display: 'flex', justifyContent: 'flex-end' }}>
      <div onClick={() => cart.setOpen(false)} style={{ position: 'absolute', inset: 0, background: 'rgba(0,0,0,.45)' }} />
      <div style={{ position: 'relative', width: 'min(440px, 100%)', height: '100%', overflowY: 'auto', background: c.background, color: s.text, padding: 20, boxShadow: `${l.dir === 'rtl' ? 10 : -10}px 0 30px rgba(0,0,0,.2)` }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
          <strong style={{ fontSize: 20 }}>{l.tr('Votre panier')}</strong>
          <button type="button" onClick={() => cart.setOpen(false)} aria-label={l.tr('Fermer')} style={{ background: 'none', border: 'none', color: 'inherit', cursor: 'pointer', padding: 6 }}><X size={22} /></button>
        </div>
        {cart.lines.length === 0 ? (
          <p style={{ opacity: 0.7, textAlign: 'center', padding: '40px 0' }}>{l.tr('Votre panier est vide.')}</p>
        ) : (
          <>
            {cart.lines.map((line) => (
              <div key={line.variantId} style={{ display: 'flex', gap: 12, padding: '12px 0', borderBottom: `1px solid ${s.text}1a` }}>
                <div style={{ width: 72, flexShrink: 0 }}><Img l={l} src={line.image} photo="thumb" /></div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontWeight: 600, lineHeight: 1.3 }}>{line.name}</div>
                  {line.variantLabel && <div style={{ fontSize: 13, opacity: 0.7, whiteSpace: 'pre-line' }}>{line.pack ? packContents(line.variantLabel) : line.variantLabel}</div>}
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: 8 }}>
                    <Qty l={l} value={line.quantity} onChange={(q) => cart.setQty(line.variantId, q)} />
                    <span style={{ fontWeight: 700 }}>{l.money(lineTotal(line.unitPrice, line.quantity, line.offers))}</span>
                  </div>
                </div>
                <button type="button" onClick={() => cart.remove(line.variantId)} aria-label={l.tr('Retirer {0}', [line.name])} style={{ alignSelf: 'flex-start', background: 'none', border: 'none', color: 'inherit', opacity: 0.6, cursor: 'pointer', padding: 4 }}><Trash2 size={17} /></button>
              </div>
            ))}
            <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 800, fontSize: 18, margin: '16px 0 20px' }}>
              <span>{l.tr('Sous-total')}</span><span>{l.money(cart.total)}</span>
            </div>
            <OrderForm l={l} preview={preview} lines={cart.lines.map(toOrderLine)}
              total={cart.total} onDone={() => { cart.clear(); cart.setOpen(false) }} contentIds={cart.lines.map((x) => x.productId ?? '')}
              summary={cart.lines.map((x) => ({ name: x.name, variant: x.variantLabel, ...(x.pack && { pack: true }), quantity: x.quantity, total: lineTotal(x.unitPrice, x.quantity, x.offers), image: x.image }))} />
          </>
        )}
      </div>
    </div>
  )
}

export function Qty({ l, value, onChange, max = ORDER_LIMITS.quantity }: { l: Look; value: number; onChange: (q: number) => void; max?: number }) {
  const b = { background: 'none', border: 'none', color: 'inherit', cursor: 'pointer', padding: '6px 10px', display: 'grid', placeItems: 'center' } as const
  return (
    <div style={{ display: 'inline-flex', alignItems: 'center', border: `1.5px solid ${l.s.text}33`, borderRadius: Math.max(l.t.radius, 4) }}>
      <button type="button" style={b} onClick={() => onChange(value - 1)} disabled={value <= 1} aria-label={l.tr('Diminuer la quantité')}><Minus size={15} /></button>
      <span aria-live="polite" style={{ minWidth: 24, textAlign: 'center', fontWeight: 700 }}>{value}</span>
      <button type="button" style={b} onClick={() => onChange(value + 1)} disabled={value >= max} aria-label={l.tr('Augmenter la quantité')}><Plus size={15} /></button>
    </div>
  )
}

// ─── COD form ────────────────────────────────────────────────────────────────

/** Same address as GET /s/<slug>: the dashboard's /storefront-api rewrite (next.config.ts), or the local API. */
const storeUrl = (slug: string, path: string) => `${API_BASE ? `${API_BASE}/s` : '/storefront-api'}/${encodeURIComponent(slug)}/${path}`
const ordersUrl = (slug: string) => storeUrl(slug, 'orders')
const quoteUrl = (slug: string) => storeUrl(slug, 'shipping-quote')

type FieldKey = 'name' | 'phone' | 'city' | 'address'
// The city has its own field (CityField): picked in the list of cities, never prefilled with the store's own.
// label / placeholder: French keys, shown through l.tr().
const FIELDS: Array<{ key: Exclude<FieldKey, 'city'>; label: string; type: string; autoComplete: string; placeholder: string; inputMode?: 'tel' | 'text' }> = [
  { key: 'name', label: 'Nom complet', type: 'text', autoComplete: 'name', placeholder: 'Votre nom' },
  { key: 'phone', label: 'Téléphone', type: 'tel', autoComplete: 'tel', placeholder: '06 12 34 56 78', inputMode: 'tel' },
]
const ADDRESS_FIELD = { key: 'address', label: 'Adresse', type: 'text', autoComplete: 'street-address', placeholder: 'Quartier, rue, numéro' } as const

const newId = () => (typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : null)

/** Lines of the order as the thank-you page shows them (/merci). */
export type SummaryLine = OrderSummary['lines'][number]

/** Saved for this tab only, read once by /merci. Private mode / full storage: /merci shows a plain thank-you. */
function saveSummary(slug: string, summary: Omit<OrderSummary, 'storeSlug' | 'at'>) {
  try { sessionStorage.setItem(summaryKey(slug), JSON.stringify({ ...summary, storeSlug: slug, at: Date.now() })) } catch { /* no summary */ }
}

/**
 * « Plus que X DH pour la livraison gratuite » / « Livraison gratuite »: only when the merchant set a threshold.
 * Delivery already free by another rule (products, city, number of products): no « Plus que » that would say otherwise.
 */
function FreeShippingBar({ l, threshold, subtotal, free }: { l: Look; threshold: number | null; subtotal: number; free: boolean }) {
  const p = freeShippingProgress(threshold, subtotal)
  if (!p || (free && p.state === 'left')) return null
  const reached = p.state === 'reached'
  return (
    <div aria-live="polite" style={{ display: 'grid', gap: 7, padding: '11px 13px', borderRadius: Math.max(l.t.radius, 6), background: l.c.secondary, color: l.s.textOnSecondary, fontSize: 13.5 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 600 }}>
        <Truck size={17} style={{ color: l.s.accentOnSecondary, flexShrink: 0 }} />
        <span>{reached ? l.tr('Livraison gratuite') : rich(l.lang, 'Plus que {0} pour la livraison gratuite', [<strong key="left">{l.money(p.left)}</strong>])}</span>
      </div>
      <div role="progressbar" aria-label={l.tr('Livraison gratuite')} aria-valuemin={0} aria-valuemax={100} aria-valuenow={reached ? 100 : p.pct}
        style={{ height: 6, borderRadius: 999, background: `${l.s.textOnSecondary}22`, overflow: 'hidden' }}>
        <div style={{ width: `${reached ? 100 : p.pct}%`, height: '100%', borderRadius: 999, background: l.s.accentOnSecondary, transition: 'width .3s ease' }} />
      </div>
    </div>
  )
}

export function OrderForm({ l, preview, lines, total, onDone, slug, contentIds = [], summary = [], onIncomplete }: {
  l: Look; preview: boolean; lines: OrderLine[]; total: number; onDone?: () => void; slug?: string
  /** Product ids of the lines, for the Meta pixel's content_ids (same ids as the API's CAPI events). */
  contentIds?: string[]
  /** What /merci shows of this order (names, quantities, line totals), saved for this tab only. */
  summary?: SummaryLine[]
  /** Nothing to order yet, but the page can show what is still to choose (a pack): the button stays on and calls it. */
  onIncomplete?: () => void
}) {
  const storeSlug = slug ?? l.store.slug
  const router = useRouter()
  const cityRule = useCityRule()
  // No city is prefilled (not even the store's own): a buyer elsewhere would pay the wrong delivery fee.
  const [v, setV] = useState<Pick<OrderFormValues, 'name' | 'phone' | 'address'>>({ name: '', phone: '', address: '' })
  const [city, setCity] = useState<CityValue>(EMPTY_CITY)
  // Optional « Note pour le livreur »: closed behind a link, so the form stays as short as before for most buyers.
  const [note, setNote] = useState('')
  const [hp, setHp] = useState('')
  const [errors, setErrors] = useState<Partial<Record<FieldKey | 'items' | 'form' | 'coupon', string>>>({})
  // Promo code: the one applied for this tab (typed here or brought by a ?code= link), checked by every quote.
  const coupon = useCoupon()
  const [busy, setBusy] = useState(false)
  // The « Commander » scene of the store's niche (OrderCelebration): from the press until the thank-you page.
  const [celebrating, setCelebrating] = useState(false)
  const [sent, setSent] = useState(false)
  // One id per filled form: a retry or a double click is the same order (API: clientOrderId).
  const clientOrderId = useRef<string | null>(null)
  // Meta pixel: InitiateCheckout once, at the first interaction with this form (no-op without the merchant's pixel).
  const checkoutTracked = useRef(false)
  const items = lines.reduce((n, x) => n + x.quantity, 0)
  const startCheckout = () => {
    if (checkoutTracked.current || preview) return
    checkoutTracked.current = true
    const params = productEvent(contentIds, total, items)
    track('InitiateCheckout', params)
    ttTrack('InitiateCheckout', tiktokProps(params))
  }

  // Delivery fee: asked to the API (same calculation as the order), for this cart and this city.
  const reqKey = `${JSON.stringify(lines)}|${city.key ?? ''}|${coupon.code ?? ''}`
  // quote null with this key = the API did not answer (the order still goes; the API prices it the same way).
  const [answer, setAnswer] = useState<{ key: string; quote: ShippingQuote | null } | null>(null)
  useEffect(() => {
    if (preview || lines.length === 0) return
    const ctrl = new AbortController()
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(quoteUrl(storeSlug), {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: ctrl.signal,
          body: JSON.stringify({ items: lines, ...(city.key ? { cityKey: city.key } : {}), ...(coupon.code ? { couponCode: coupon.code } : {}) }),
        })
        const data = await res.json().catch(() => null) as ({ ok?: boolean } & Partial<ShippingQuote>) | null
        if (res.ok && data?.ok && typeof data.total === 'number') setAnswer({ key: reqKey, quote: data as ShippingQuote })
        else setAnswer({ key: reqKey, quote: null })
      } catch { if (!ctrl.signal.aborted) setAnswer({ key: reqKey, quote: null }) }
    }, 250)
    return () => { clearTimeout(timer); ctrl.abort() }
    // lines is summarised by reqKey
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reqKey, storeSlug, preview])
  // An answer for another cart or city is never shown: the total follows what is on screen.
  const quote = answer?.key === reqKey ? answer.quote : null
  const quoting = !preview && lines.length > 0 && answer?.key !== reqKey
  const discount = couponDiscount(quote)
  const cityKnown = city.key !== null || (city.free && city.text.trim().length >= 2)
  const row = deliveryRow(quote, cityKnown)
  const payable = payableTotal(quote, cityKnown, total)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (busy || preview) return
    if (!lines.length && onIncomplete) return onIncomplete()
    const check = checkOrder({ ...v, city: city.text, cityKey: city.key, note }, lines)
    if (!check.ok) {
      setErrors({ [check.field === 'quantity' ? 'items' : check.field]: check.message })
      return
    }
    // Zones only: a city of the list, or nothing (the API refuses the same, 422 city).
    if (cityRule && !city.key) {
      setErrors({ city: city.text.trim().length >= 2 ? CITY_NOT_DELIVERED : 'Choisissez votre ville dans la liste' })   // French: shown through l.api()
      return
    }
    setErrors({})
    setBusy(true)
    // The scene plays while the order is sent; never when the buyer's phone asks for less motion or the merchant turned it off.
    const play = orderAnimationOn(l.store.sections) && !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    const started = Date.now()
    if (play) { setSent(false); setCelebrating(true) }
    clientOrderId.current ??= newId()
    const sentCode = couponToSend(coupon.code, quote?.coupon)
    try {
      const res = await fetch(ordersUrl(storeSlug), {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        // fbp / fbc / ttclid / ttp / page URL only when the merchant's pixels are on (body only, never the URL).
        // The promo code only when the latest quote did not refuse it (the API checks it again, phone included).
        body: JSON.stringify({ ...check.body, ...(sentCode ? { couponCode: sentCode } : {}), clientOrderId: clientOrderId.current, sellio_hp: hp, ...tiktokAttribution(), ...orderAttribution() }),
      })
      const data = await res.json().catch(() => ({})) as { ok?: boolean; total?: number; subtotal?: number; shippingFee?: number; discount?: number; couponCode?: string; duplicate?: boolean; message?: string; field?: string }
      if (res.ok && data.ok) {
        // No Purchase here: an order placed is not a sale yet. The API sends Purchase to the merchant's pixels only
        // when the customer confirms on WhatsApp (with the fbp / fbc / ttclid / _ttp sent in this body).
        clientOrderId.current = null
        // Thank-you page: the summary goes through sessionStorage (nothing about the order is in the URL), and
        // /merci fires no pixel event.
        saveSummary(storeSlug, {
          lines: summary, city: city.text.trim(),
          subtotal: typeof data.subtotal === 'number' ? data.subtotal : null,
          shippingFee: typeof data.shippingFee === 'number' ? data.shippingFee : null,
          total: typeof data.total === 'number' ? data.total : null,
          ...(typeof data.couponCode === 'string' && typeof data.discount === 'number' ? { couponCode: data.couponCode, discount: data.discount } : {}),
        })
        setV((x) => ({ ...x, address: '' }))
        setNote('')
        // A code used by this order is not kept for the next one (most codes are once per customer).
        if (data.couponCode) coupon.apply(null)
        // The scene ends on its own (SCENE_MS from the press): a fast answer waits for it, a slow one does not wait more.
        // onDone after it: in the cart drawer it closes the drawer, which would cut the scene.
        if (play) { setSent(true); await new Promise((r) => setTimeout(r, Math.max(0, SCENE_MS - (Date.now() - started)))) }
        onDone?.()
        router.push(`${l.base}/merci`)
        return
      }
      setCelebrating(false)
      // Code refused when the order was placed (already used by this phone, limit reached meanwhile...): the buyer
      // sees why and the price without it, and presses again. Never dropped silently.
      if (data.field === 'coupon') {
        coupon.apply(null)
        setErrors({ coupon: data.message || 'Code promo invalide' })
        return
      }
      const field = data.field === 'quantity' ? 'items' : data.field
      const message = data.message || (res.status === 429 ? 'Trop de commandes en ce moment, réessayez dans une minute' : 'Commande non enregistrée, réessayez')
      if (field && ['name', 'phone', 'city', 'address', 'items'].includes(field)) setErrors({ [field]: message })
      else setErrors({ form: message })
    } catch {
      setCelebrating(false)
      setErrors({ form: 'Connexion impossible. Vérifiez votre connexion et réessayez.' })
    } finally { setBusy(false) }
  }

  // Errors are kept as the API / checkOrder word them (French) and shown in the buyer's language.
  const err = (k: FieldKey) => (errors[k] ? l.api(errors[k]) : undefined)
  const field = (f: { key: Exclude<FieldKey, 'city'>; label: string; type: string; autoComplete: string; placeholder: string; inputMode?: 'tel' | 'text' }) => (
    <label key={f.key} style={{ display: 'grid', gap: 5, fontSize: 14, fontWeight: 600 }}>
      {l.tr(f.label)}
      {/* A phone number reads left to right in every language (« 06 12 34 56 78 »), aligned like the other fields. */}
      <input className="sf-input" name={f.key} type={f.type} inputMode={f.inputMode} autoComplete={f.autoComplete} placeholder={l.tr(f.placeholder)}
        {...(f.type === 'tel' && { dir: 'ltr', style: { textAlign: l.dir === 'rtl' ? 'right' : 'left' } })}
        value={v[f.key]} onChange={(e) => { setV((x) => ({ ...x, [f.key]: e.target.value })); if (errors[f.key]) setErrors((x) => ({ ...x, [f.key]: undefined })) }}
        aria-invalid={!!err(f.key)} aria-describedby={err(f.key) ? `sf-err-${f.key}` : undefined} maxLength={f.key === 'address' ? 200 : 80} required />
      {err(f.key) && <span id={`sf-err-${f.key}`} style={{ color: '#dc2626', fontWeight: 500, fontSize: 13 }}>{err(f.key)}</span>}
    </label>
  )
  return (
    <form onSubmit={submit} onFocus={startCheckout} onInput={startCheckout} noValidate style={{ display: 'grid', gap: 12 }}>
      {celebrating && <OrderCelebration l={l} done={sent} />}
      {quote && <FreeShippingBar l={l} threshold={quote.freeThreshold} subtotal={quote.subtotal - discount} free={quote.freeShipping} />}
      {quote && freeItemsLeft(quote) !== null && (
        <p aria-live="polite" style={{ display: 'flex', alignItems: 'center', gap: 8, margin: 0, padding: '9px 13px', borderRadius: Math.max(l.t.radius, 6), background: l.c.secondary, color: l.s.textOnSecondary, fontSize: 13.5, fontWeight: 600 }}>
          <Truck size={17} style={{ color: l.s.accentOnSecondary, flexShrink: 0 }} />
          {l.tn('Ajoutez encore {0} produits pour la livraison gratuite', freeItemsLeft(quote)!)}
        </p>
      )}
      {FIELDS.map(field)}
      <CityField l={l} value={city} error={err('city')} errorId="sf-err-city"
        onChange={(c) => { setCity(c); if (errors.city) setErrors((x) => ({ ...x, city: undefined })) }} />
      {field(ADDRESS_FIELD)}
      <CourierNote l={l} value={note} onChange={setNote} />
      {(coupon.enabled || coupon.code || errors.coupon) && (
        <CouponBox l={l} code={coupon.code} answer={quote?.coupon} checking={quoting && !!coupon.code} orderError={errors.coupon}
          onApply={(c) => { coupon.apply(c); setErrors((x) => ({ ...x, coupon: undefined })) }} />
      )}
      <Honeypot value={hp} onChange={setHp} />
      {errors.items && <div role="alert" style={{ color: '#dc2626', fontSize: 14 }}>{l.api(errors.items)}</div>}
      {errors.form && <div role="alert" style={{ color: '#dc2626', fontSize: 14 }}>{l.api(errors.form)}</div>}
      {(row || discount > 0) && (
        <dl aria-live="polite" style={{ margin: '4px 0 0', display: 'grid', gap: 4, fontSize: 14 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between' }}><dt>{l.tr('Sous-total')}</dt><dd style={{ margin: 0 }}>{l.money(quote?.subtotal ?? total)}</dd></div>
          {discount > 0 && quote?.coupon?.ok && (
            <div style={{ display: 'flex', justifyContent: 'space-between', color: '#15803d' }}><dt>{l.tr('Code {0}', [quote.coupon.code])}</dt><dd style={{ margin: 0, fontWeight: 600 }}>-{l.money(discount)}</dd></div>
          )}
          {row && <div style={{ display: 'flex', justifyContent: 'space-between' }}><dt>{l.tr(row.label)}</dt><dd style={{ margin: 0, fontWeight: 600 }}>{row.fee !== null ? l.money(row.fee) : l.tr(row.value)}</dd></div>}
          <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 800, fontSize: 16 }}><dt>{l.tr('Total')}</dt><dd style={{ margin: 0 }}>{l.money(payable)}</dd></div>
        </dl>
      )}
      <button type="submit" disabled={busy || preview || (lines.length === 0 && !onIncomplete)} style={btnStyle(l, { width: '100%', marginTop: 4 })}>
        {busy && <Loader2 size={18} className="animate-spin" />}
        {preview ? l.tr('Commandes désactivées (aperçu)') : l.tr('Commander — {0} à la livraison', [l.money(payable)])}
      </button>
      <div style={{ fontSize: 12.5, opacity: 0.7, textAlign: 'center' }}>{l.tr('Paiement à la livraison. Confirmation sur WhatsApp.')}</div>
    </form>
  )
}

/**
 * « Note pour le livreur » (optional): a link that opens a short text box; « Retirer » empties and closes it. Plain
 * text, ORDER_NOTE_MAX characters (the API cleans it the same way and sends it in the carrier's note field).
 */
function CourierNote({ l, value, onChange }: { l: Look; value: string; onChange: (v: string) => void }) {
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLTextAreaElement>(null)
  useEffect(() => { if (open) box.current?.focus() }, [open])
  const linkBtn: React.CSSProperties = { background: 'none', border: 'none', padding: 0, font: 'inherit', fontSize: 13.5, fontWeight: 600, color: l.s.text, textDecoration: 'underline', cursor: 'pointer' }
  if (!open && !value) {
    return (
      <button type="button" onClick={() => setOpen(true)} aria-expanded={false} aria-controls="sf-note"
        style={{ ...linkBtn, justifySelf: 'start', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
        <NotebookPen size={15} />{l.tr('Ajouter une note pour le livreur')}
      </button>
    )
  }
  const left = ORDER_NOTE_MAX - value.length
  return (
    <div style={{ display: 'grid', gap: 5 }}>
      <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 8 }}>
        <label htmlFor="sf-note" style={{ fontSize: 14, fontWeight: 600 }}>
          {l.tr('Note pour le livreur')} <span style={{ fontWeight: 400, opacity: 0.7 }}>{l.tr('(facultatif)')}</span>
        </label>
        <button type="button" onClick={() => { onChange(''); setOpen(false) }} style={{ ...linkBtn, fontSize: 13, flexShrink: 0 }}>{l.tr('Retirer')}</button>
      </div>
      <textarea id="sf-note" ref={box} className="sf-input" name="note" rows={2} maxLength={ORDER_NOTE_MAX} autoComplete="off"
        value={value} onChange={(e) => onChange(e.target.value)} placeholder={l.tr('Ex : appelez-moi avant de venir, je suis là après 18h')}
        aria-describedby="sf-note-count" style={{ resize: 'vertical', minHeight: 64, lineHeight: 1.4 }} />
      <span id="sf-note-count" aria-live="polite" dir="ltr"
        style={{ justifySelf: 'end', fontSize: 12, opacity: left <= 20 ? 0.9 : 0.55, color: left <= 20 ? '#b45309' : undefined }}>
        {value.length}/{ORDER_NOTE_MAX}
      </span>
    </div>
  )
}

/**
 * « Code promo »: a link that opens the field (only when the store has a usable code, or one is applied), then the
 * code applied with what it gives, or why it was refused. Enter applies the code; it never sends the order.
 */
function CouponBox({ l, code, answer, checking, orderError, onApply }: {
  l: Look; code: string | null; answer: QuoteCoupon | undefined; checking: boolean; orderError?: string
  onApply: (code: string | null) => void
}) {
  const [open, setOpen] = useState(false)
  const [typed, setTyped] = useState('')
  const [local, setLocal] = useState<string | null>(null)
  const applied = code && answer?.ok ? answer : null
  const refused = code && answer && !answer.ok ? answer : null
  const apply = () => {
    const c = normalizeCode(typed)
    if (!c) { setLocal('Code promo invalide'); return }   // French: shown through l.api()
    setLocal(null)
    onApply(c)
  }
  const remove = () => { onApply(null); setTyped(''); setLocal(null); setOpen(true) }
  const box: React.CSSProperties = { display: 'grid', gap: 6, fontSize: 14 }
  const linkBtn: React.CSSProperties = { background: 'none', border: 'none', padding: 0, font: 'inherit', fontSize: 13.5, fontWeight: 600, color: l.s.text, textDecoration: 'underline', cursor: 'pointer' }

  if (code && !refused) {
    return (
      <div aria-live="polite" style={{ ...box, gridTemplateColumns: '1fr auto', alignItems: 'center', padding: '10px 12px', borderRadius: Math.max(l.t.radius, 6), border: `1.5px dashed ${applied ? '#16a34a' : l.s.text + '55'}`, background: applied ? '#16a34a12' : 'transparent' }}>
        <span style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
          {checking ? <Loader2 size={16} className="animate-spin" style={{ flexShrink: 0 }} /> : <TicketPercent size={17} style={{ color: applied ? '#16a34a' : undefined, flexShrink: 0 }} />}
          <span style={{ minWidth: 0 }}>
            <strong style={{ letterSpacing: 0.4 }}>{code}</strong>
            <span style={{ display: 'block', fontSize: 12.5, opacity: 0.8 }}>
              {checking ? l.tr('Vérification du code…')
                : applied ? (applied.discount > 0
                  ? l.tr(applied.freeShipping ? 'Code appliqué : -{0} et livraison offerte' : 'Code appliqué : -{0}', [l.money(applied.discount)])
                  : l.tr(applied.freeShipping ? 'Code appliqué : livraison offerte' : 'Code appliqué'))
                : l.tr('Le code sera vérifié avec votre commande')}
            </span>
          </span>
        </span>
        <button type="button" onClick={remove} style={linkBtn}>{l.tr('Retirer')}</button>
      </div>
    )
  }
  if (!open && !refused && !orderError) {
    return <button type="button" onClick={() => setOpen(true)} style={{ ...linkBtn, justifySelf: 'start', display: 'inline-flex', alignItems: 'center', gap: 6 }}><TicketPercent size={15} />{l.tr('Vous avez un code promo ?')}</button>
  }
  const raw = local ?? refused?.message ?? orderError ?? null
  const message = raw ? l.api(raw) : null
  return (
    <div style={box}>
      <label htmlFor="sf-coupon" style={{ fontWeight: 600 }}>{l.tr('Code promo')}</label>
      <div style={{ display: 'flex', gap: 8 }}>
        <input id="sf-coupon" className="sf-input" value={typed} autoComplete="off" autoCapitalize="characters" spellCheck={false} maxLength={40}
          placeholder={l.tr('Votre code')} aria-invalid={!!message} aria-describedby={message ? 'sf-err-coupon' : undefined}
          onChange={(e) => { setTyped(e.target.value); setLocal(null) }}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); apply() } }}
          style={{ textTransform: 'uppercase', flex: 1, minWidth: 0 }} />
        <button type="button" onClick={apply} disabled={!typed.trim()} style={btnStyle(l, { flexShrink: 0, padding: '0 18px' })}>{l.tr('Appliquer')}</button>
      </div>
      {message && (
        <span id="sf-err-coupon" role="alert" style={{ color: '#dc2626', fontWeight: 500, fontSize: 13 }}>
          {refused && !local ? l.tr('{0} : {1}', [code ?? '', message]) : message}{refused?.minSubtotal && !local ? ` ${l.tr('({0} de produits)', [l.money(refused.minSubtotal)])}` : ''}
          {refused && !local && <> · <button type="button" onClick={remove} style={{ ...linkBtn, fontSize: 13, color: '#dc2626' }}>{l.tr('Retirer')}</button></>}
        </span>
      )}
    </div>
  )
}

/**
 * Anti-bot field: no person sees it, and nothing may fill it for them.
 * - Browsers and password managers guess a field from its name, id and label: it has no id, no label
 *   and a meaningless name (`sellio_hp` is only the key of the request body).
 * - autoComplete="off" is not always obeyed, so it is also read-only until focused: autofill skips
 *   read-only fields, and a person never focuses it (clipped to nothing, tabIndex -1).
 * - The data-* attributes opt out of LastPass, 1Password, Bitwarden and Dashlane.
 */
function Honeypot({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const [locked, setLocked] = useState(true)
  return (
    <input type="text" name="sf_x7q" value={value} onChange={(e) => onChange(e.target.value)}
      readOnly={locked} onFocus={() => setLocked(false)} tabIndex={-1} autoComplete="off" aria-hidden
      data-lpignore="true" data-1p-ignore="true" data-bwignore="true" data-form-type="other"
      // Clipped where it stands, never moved off screen: the page is left to right around an Arabic store, and a field
      // pushed 10 000 px to the right let the buyer scroll sideways into nothing.
      style={{ position: 'absolute', width: 1, height: 1, padding: 0, border: 0, margin: -1, opacity: 0, clipPath: 'inset(50%)', pointerEvents: 'none' }} />
  )
}

/** Toast after « Ajouter au panier », in the buyer's language. */
export function addedToast(l: Look, ok: boolean, name: string, openCart: () => void) {
  if (!ok) { toast.error(l.tr('{0} articles maximum par produit et {1} produits au maximum', [ORDER_LIMITS.quantity, ORDER_LIMITS.lines])); return }
  toast.success(l.tr('{0} ajouté au panier', [name]), { action: { label: l.tr('Voir le panier'), onClick: openCart } })
}
