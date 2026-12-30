'use client'

// The call screen of one order: who the customer is and his history with this shop, what he ordered, the
// address (fixable during the call), Appeler / WhatsApp, and the four results at thumb height. While it is open
// the order is locked for the others (10 minutes, renewed), so two people never call the same customer.
import { useEffect, useRef, useState } from 'react'
import { WifiOff, ChevronDown, ChevronLeft, ChevronUp, Clock, Layers, Loader2, MapPin, MessageCircle, NotebookPen, Pencil, Phone, PhoneOff, ShieldAlert, Truck, X, Check } from 'lucide-react'
import { toast } from 'sonner'
import { tx } from '@/lib/i18n'
import { confirmApi, ApiError } from '@/lib/confirm-api'
import { clock as hhmm, isOffline, offlineStore } from '@/lib/confirm-offline'
import {
  CANCEL_REASONS, CLAIM_RENEW_MS, scrollEdge, swipeDir, callTiming, customerTone, decisionBody, money, recallPresets, since, telHref, waHref, waText,
  type OrderDetail, type Outcome,
} from '@/lib/confirm'
import Badge from './Badge'
import { ProductThumb } from '@/components/ui/ProductThumb'
import { groupByPack } from '@/lib/store-packs'

export type Decision = { body: ReturnType<typeof decisionBody> & { callMs?: number; callStartedAt?: string }; name: string }
type Sheet = null | 'cancel' | 'unreachable' | 'postpone'

const PRESET_LABEL = { h1: 'Dans 1 h', h3: 'Dans 3 h', evening: 'Ce soir 19 h', tomorrow: 'Demain 10 h' } as const
const STATUS_LABEL: Record<string, string> = {
  delivered: 'Livrée', returned: 'Retournée', canceled: 'Annulée', cancelled: 'Annulée', confirmed: 'Confirmée', in_delivery: 'En livraison', blocked: 'Bloquée',
}

export default function CallScreen({ orderId, shop, canShip, canEdit = true, onClose, onDecide, nav, siblings = [], enter = null }: {
  orderId: string; shop: string; canShip: boolean; canEdit?: boolean; onClose: () => void; onDecide: (orderId: string, d: Decision) => void
  /** The orders around this one in its list: swipe up / down (or the arrows) moves to them. */
  nav?: { prev: string | null; next: string | null; pos: number; total: number; go: (id: string, dir: 'next' | 'prev') => void }
  /** Where it came from: slides in from below (next) or from above (previous). */
  enter?: 'next' | 'prev' | null
  /** The customer's other open orders in the same list: shown, each decided on its own. */
  siblings?: string[]
}) {
  const [o, setO] = useState<OrderDetail | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busyBy, setBusyBy] = useState<string | null>(null)
  const [sheet, setSheet] = useState<Sheet>(null)
  const touch = useRef<{ x: number; y: number; edge: { atTop: boolean; atBottom: boolean } } | null>(null)
  // Each order starts at its top, and pulling down at the top changes order instead of reloading the page.
  useEffect(() => {
    window.scrollTo(0, 0)
    const root = document.documentElement
    const before = root.style.overscrollBehaviorY
    root.style.overscrollBehaviorY = 'contain'
    return () => { root.style.overscrollBehaviorY = before }
  }, [])
  const [editing, setEditing] = useState(false)
  const [shipping, setShipping] = useState(false)
  const [savedAt, setSavedAt] = useState<number | null>(null)
  const decided = useRef(false)
  // Estimated call time: the tap on « Appeler », and whether the app went to the background after it (dialer).
  const callStart = useRef<number | null>(null)
  const wentHidden = useRef(false)
  useEffect(() => {
    const onVis = () => { if (document.visibilityState === 'hidden' && callStart.current != null) wentHidden.current = true }
    document.addEventListener('visibilitychange', onVis)
    return () => document.removeEventListener('visibilitychange', onVis)
  }, [])

  useEffect(() => {
    let alive = true
    let renew: ReturnType<typeof setInterval> | null = null
    const take = () => confirmApi.claim(orderId).then(() => { if (alive) setBusyBy(null) }).catch((e) => {
      if (alive && e instanceof ApiError && e.code === 'BUSY') setBusyBy(e.message)
    })
    // Only an order that waits for a decision is taken (« X appelle déjà »): one opened from « Commandes » is just read.
    confirmApi.order(orderId).then((d) => {
      if (!alive) return
      setO(d); setSavedAt(null)
      offlineStore.saveSheet(d)
      if (d.decidable) { take(); renew = setInterval(take, CLAIM_RENEW_MS) }
    }).catch((e) => {
      if (!alive) return
      // No network: the sheet kept on this phone (read ahead or opened before). No lock is taken offline.
      const kept = isOffline(e) ? offlineStore.sheet(orderId) : null
      if (kept) { setO(kept.d); setSavedAt(kept.at); return }
      setError(e instanceof ApiError ? tx(e.message) : isOffline(e) ? tx('Pas de connexion, et cette commande n’est pas encore enregistrée sur ce téléphone.') : tx('Pas de connexion. Réessayez.'))
    })
    return () => {
      alive = false
      if (renew) clearInterval(renew)
      if (!decided.current && renew) confirmApi.release(orderId).catch(() => {})
    }
  }, [orderId])

  function decide(action: Outcome, opts: { recallAt?: Date | null; note?: string | null } = {}) {
    if (!o) return
    decided.current = true
    setSheet(null)
    onDecide(o.id, { body: { ...decisionBody(action, opts), ...(callTiming(callStart.current, wentHidden.current) ?? {}) }, name: o.name })
  }

  async function ship() {
    if (!o || shipping) return
    setShipping(true)
    try {
      const r = await confirmApi.ship(o.id)
      toast.success(r.trackingCode ? tx('Envoyée au livreur : {0}', [r.trackingCode]) : tx('Envoyée au livreur'))
      setO(await confirmApi.order(o.id))
    } catch (e) { toast.error(e instanceof ApiError ? tx(e.message) : tx('Envoi impossible, réessayez.')) }
    finally { setShipping(false) }
  }

  const wa = o ? waHref(o.phone, waText(o.name, shop, o.products)) : null
  const tone = o ? customerTone(o.customer) : 'new'
  const locked = !!busyBy

  return (
    <main className={`mx-auto flex min-h-dvh max-w-lg flex-col ${enter === 'next' ? 'animate-in fade-in slide-in-from-bottom-10 duration-200' : enter === 'prev' ? 'animate-in fade-in slide-in-from-top-10 duration-200' : ''}`}
      style={{ paddingTop: 'env(safe-area-inset-top)' }}
      onTouchStart={(e) => {
        const t = e.target as HTMLElement
        // Not while typing, picking a result or scrolling a strip; the page's edge is read when the finger lands.
        touch.current = sheet || editing || t.closest('input, textarea, select, [data-no-swipe]') ? null
          : { x: e.touches[0]!.clientX, y: e.touches[0]!.clientY, edge: scrollEdge(window.scrollY, window.innerHeight, document.documentElement.scrollHeight) }
      }}
      onTouchEnd={(e) => {
        const s0 = touch.current
        touch.current = null
        if (!s0 || !nav) return
        const dir = swipeDir(e.changedTouches[0]!.clientX - s0.x, e.changedTouches[0]!.clientY - s0.y, s0.edge)
        const to = dir === 'next' ? nav.next : dir === 'prev' ? nav.prev : null
        if (to && dir) nav.go(to, dir)
      }}>
      <header className="sticky top-0 z-20 flex items-center gap-2 border-b border-border bg-background/95 px-2 py-2 backdrop-blur">
        <button type="button" onClick={onClose} aria-label={tx('Retour')} className="flex h-11 w-11 items-center justify-center rounded-full"><ChevronLeft size={24} className="rtl:rotate-180" /></button>
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold">{o?.ref ? `#${o.ref}` : tx('Commande')}</p>
          {o && <p className="text-xs text-muted-foreground">{tx('il y a {0}', [since(o.createdAt)])}{o.attempts ? ` · ${tx('{0} appel(s) sans réponse', [o.attempts])}` : ''}</p>}
        </div>
        {nav && nav.total > 1 && nav.pos > 0 && (
          <div className="flex shrink-0 items-center gap-1">
            <button type="button" disabled={!nav.prev} onClick={() => nav.prev && nav.go(nav.prev, 'prev')} aria-label={tx('Commande précédente')}
              className="flex h-11 w-10 items-center justify-center rounded-full disabled:opacity-30"><ChevronUp size={22} /></button>
            <span className="min-w-10 text-center text-xs font-semibold text-muted-foreground" dir="ltr">{nav.pos}/{nav.total}</span>
            <button type="button" disabled={!nav.next} onClick={() => nav.next && nav.go(nav.next, 'next')} aria-label={tx('Commande suivante')}
              className="flex h-11 w-10 items-center justify-center rounded-full disabled:opacity-30"><ChevronDown size={22} /></button>
          </div>
        )}
      </header>

      {!o && !error && <div className="flex flex-1 items-center justify-center"><Loader2 className="animate-spin text-muted-foreground" /></div>}
      {error && <p className="m-4 rounded-xl border border-border bg-card p-4 text-center">{error}</p>}

      {o && (
        <div className="flex-1 space-y-3 px-4 pb-64 pt-3">
          {locked && <p className="flex items-center gap-2 rounded-xl bg-warning/15 p-3 text-sm font-medium"><ShieldAlert size={18} />{tx(busyBy!)}</p>}
          {siblings.length > 0 && (
            <div className="rounded-xl border border-brand/30 bg-brand/5 p-3 text-sm">
              <p className="font-semibold">{tx('Ce client a aussi {0} autre(s) commande(s)', [siblings.length])}</p>
              <p className="text-muted-foreground">{tx('Une seule fois au téléphone, mais chaque commande se décide à part : ses produits, son total et son colis restent les siens.')}</p>
              {nav && (
                <div className="mt-2 flex flex-wrap gap-2">
                  {siblings.map((id, i) => (
                    <button key={id} type="button" onClick={() => nav.go(id, 'next')} className="h-9 rounded-lg border border-border bg-card px-3 font-semibold">
                      {siblings.length > 1 ? tx('Voir la commande {0}', [i + 2]) : tx('Voir l’autre commande')}</button>
                  ))}
                </div>
              )}
            </div>
          )}
          {o.attempts > 0 && <p className="flex items-center gap-2 rounded-xl bg-warning/15 p-3 text-sm font-semibold"><PhoneOff size={18} className="shrink-0" />{tx('Injoignable {0} fois', [o.attempts])}</p>}
          {savedAt != null && <p className="flex items-center gap-2 rounded-xl bg-warning/10 p-3 text-sm"><WifiOff size={18} className="shrink-0 text-warning" />{tx('Hors ligne : fiche enregistrée à {0}. Votre décision partira au retour du réseau.', [hhmm(savedAt)])}</p>}

          <section className="rounded-2xl border border-border bg-card p-4">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <h1 className="truncate text-2xl font-bold">{o.name || tx('Client sans nom')}</h1>
                <p className="mt-1 text-base text-muted-foreground" dir="ltr">{o.phone}</p>
              </div>
              <CustomerBadge tone={tone} o={o} />
            </div>
            {o.customer && o.customer.previousOrders > 0 && (
              <p className="mt-3 text-sm">
                {tx('{0} commande(s) avant', [o.customer.previousOrders])} · <b className="text-success">{tx('{0} livrée(s)', [o.customer.delivered])}</b>
                {o.customer.returned > 0 && <> · <b className="text-destructive">{tx('{0} retournée(s)', [o.customer.returned])}</b></>}
                {o.customer.cancelled > 0 && <> · {tx('{0} annulée(s)', [o.customer.cancelled])}</>}
              </p>
            )}
            <div className="mt-4 grid grid-cols-2 gap-2">
              <a href={telHref(o.phone)} onClick={() => { callStart.current = Date.now(); wentHidden.current = false }} className="flex h-14 items-center justify-center gap-2 rounded-xl bg-brand text-lg font-semibold text-brand-foreground"><Phone size={20} />{tx('Appeler')}</a>
              {wa
                ? <a href={wa} target="_blank" rel="noopener noreferrer" className="flex h-14 items-center justify-center gap-2 rounded-xl bg-[#25D366] text-lg font-semibold text-white"><MessageCircle size={20} />WhatsApp</a>
                : <span className="flex h-14 items-center justify-center rounded-xl bg-muted text-sm text-muted-foreground">{tx('Numéro invalide')}</span>}
            </div>
          </section>

          <section className="rounded-2xl border border-border bg-card p-4">
            <ul className="space-y-2">
              {groupByPack(o.items, (i) => i.pack).map((g) => (
                <li key={g.items[0].index} className={g.pack ? 'space-y-2 rounded-xl border border-border p-3' : undefined}>
                  {g.pack && (
                    <p className="flex items-center justify-between gap-3 font-semibold">
                      <span className="flex min-w-0 items-center gap-2"><Layers size={16} className="shrink-0 text-brand" />{g.pack}</span>
                      <span className="shrink-0 text-sm text-muted-foreground" dir="ltr">{money(g.items.reduce((n, { item: i }) => n + i.price * i.quantity, 0), o.currency)}</span>
                    </p>
                  )}
                  {g.items.map(({ item: i, index }) => (
                    <div key={index} className="flex items-center justify-between gap-3">
                      <ProductThumb src={i.image} size="lg" alt={i.name} />
                      <span className="min-w-0 flex-1"><b>{i.quantity > 1 ? `${i.quantity} × ` : ''}</b>{i.name}{i.variant ? <span className="text-muted-foreground"> · {i.variant}</span> : null}</span>
                      {!g.pack && i.price > 0 && <span className="shrink-0 text-sm text-muted-foreground" dir="ltr">{money(i.price * i.quantity, o.currency)}</span>}
                    </div>
                  ))}
                </li>
              ))}
            </ul>
            {o.shippingFee != null && o.shippingFee > 0 && <p className="mt-2 flex justify-between text-sm text-muted-foreground"><span>{tx('Livraison')}</span><span dir="ltr">{money(o.shippingFee, o.currency)}</span></p>}
            <p className="mt-3 flex items-center justify-between border-t border-border pt-3 text-lg font-bold"><span>{tx('Total à payer')}</span><span dir="ltr">{money(o.total, o.currency)}</span></p>
          </section>

          <section className="rounded-2xl border border-border bg-card p-4">
            {editing
              ? <EditForm o={o} onCancel={() => setEditing(false)} onSaved={(d) => { setO(d); setEditing(false); toast.success(tx('Adresse enregistrée')) }} />
              : <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="flex items-center gap-1 font-semibold"><MapPin size={16} />{o.city || tx('Ville manquante')}</p>
                    <p className="mt-1 text-sm text-muted-foreground">{o.address || tx('Adresse manquante')}</p>
                    {o.customerNote && (
                      <p dir="auto" className="mt-2 flex items-start gap-1.5 rounded-lg bg-amber-500/10 px-2.5 py-2 text-sm [overflow-wrap:anywhere]">
                        <NotebookPen size={15} className="mt-0.5 shrink-0 text-amber-600" aria-hidden />
                        <span><span className="font-semibold">{tx('Note pour le livreur')} :</span> {o.customerNote}</span>
                      </p>
                    )}
                  </div>
                  {o.decidable && canEdit && <button type="button" onClick={() => setEditing(true)} className="flex h-10 shrink-0 items-center gap-1 rounded-lg border border-border px-3 text-sm font-medium"><Pencil size={14} />{tx('Modifier')}</button>}
                </div>}
          </section>

          {(o.customer?.last.length ?? 0) > 0 && (
            <details className="rounded-2xl border border-border bg-card p-4">
              <summary className="cursor-pointer font-semibold">{tx('Ses dernières commandes')}</summary>
              <ul className="mt-2 space-y-1 text-sm">
                {o.customer!.last.map((l, k) => (
                  <li key={k} className="flex justify-between gap-2"><span className="truncate">{new Date(l.at).toLocaleDateString()} · {l.products}</span><span className="shrink-0">{tx(STATUS_LABEL[l.status] ?? 'En cours')}</span></li>
                ))}
              </ul>
            </details>
          )}

          {o.calls.length > 0 && (
            <section className="rounded-2xl border border-border bg-card p-4 text-sm">
              <p className="mb-2 font-semibold">{tx('Appels précédents')}</p>
              <ul className="space-y-1">
                {o.calls.map((c, k) => (
                  <li key={k} className="text-muted-foreground">
                    {new Date(c.at).toLocaleString(undefined, { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })} · {c.by} · {tx(OUTCOME[c.outcome] ?? c.outcome)}{c.note ? ` · ${c.note}` : ''}
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      )}

      {o && nav?.next && (
        <p className="flex items-center justify-center gap-1.5 pb-4 text-xs text-muted-foreground"><ChevronUp size={14} />{tx('Glissez vers le haut : commande suivante')}</p>
      )}

      {o && o.decidable && (
        <footer className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-background/95 px-4 pt-3 backdrop-blur" style={{ paddingBottom: 'calc(env(safe-area-inset-bottom) + 12px)' }}>
          <div className="mx-auto max-w-lg space-y-2">
            <button type="button" disabled={locked} onClick={() => decide('confirm')}
              className="flex h-16 w-full items-center justify-center gap-2 rounded-2xl bg-success text-xl font-bold text-white disabled:opacity-40"><Check size={24} />{tx('Confirmer')}</button>
            <div className="grid grid-cols-3 gap-2">
              <button type="button" disabled={locked} onClick={() => setSheet('unreachable')} className="flex h-14 flex-col items-center justify-center rounded-xl border border-border bg-card text-xs font-semibold disabled:opacity-40"><PhoneOff size={18} />{tx('Ne répond pas')}</button>
              <button type="button" disabled={locked} onClick={() => setSheet('postpone')} className="flex h-14 flex-col items-center justify-center rounded-xl border border-border bg-card text-xs font-semibold disabled:opacity-40"><Clock size={18} />{tx('Rappeler')}</button>
              <button type="button" disabled={locked} onClick={() => setSheet('cancel')} className="flex h-14 flex-col items-center justify-center rounded-xl border border-destructive/40 bg-card text-xs font-semibold text-destructive disabled:opacity-40"><X size={18} />{tx('Annuler')}</button>
            </div>
          </div>
        </footer>
      )}
      {o && !o.decidable && (
        <footer className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-background/95 px-4 pt-3" style={{ paddingBottom: 'calc(env(safe-area-inset-bottom) + 12px)' }}>
          <div className="mx-auto max-w-lg space-y-2">
            <p className="text-center text-sm text-muted-foreground">{tx('Cette commande n’attend plus de confirmation.')}</p>
            {o.status === 'confirmed' && !o.shipped && canShip && (
              <button type="button" disabled={shipping} onClick={ship} className="flex h-14 w-full items-center justify-center gap-2 rounded-xl bg-brand font-semibold text-brand-foreground disabled:opacity-60">
                {shipping ? <Loader2 size={18} className="animate-spin" /> : <Truck size={18} />}{tx('Envoyer au livreur (1 action)')}
              </button>
            )}
          </div>
        </footer>
      )}

      {sheet && o && <DecisionSheet kind={sheet} onClose={() => setSheet(null)} onPick={decide} />}
    </main>
  )
}

const OUTCOME: Record<string, string> = { confirmed: 'Confirmée', canceled: 'Annulée', unreachable: 'Injoignable', postponed: 'Rappel prévu' }

function CustomerBadge({ tone, o }: { tone: ReturnType<typeof customerTone>; o: OrderDetail }) {
  if (o.customer?.blocked) return <Badge tone="danger"><ShieldAlert size={12} />{tx('Client bloqué')}</Badge>
  if (tone === 'new') return <Badge tone="brand">{tx('Nouveau client')}</Badge>
  const rate = o.customer?.deliveryRate
  const label = rate == null ? tx('Déjà client') : tx('{0} % livrées', [rate])
  return <Badge tone={tone === 'good' ? 'success' : tone === 'danger' ? 'danger' : 'warning'}>{label}</Badge>
}

function DecisionSheet({ kind, onClose, onPick }: { kind: Exclude<Sheet, null>; onClose: () => void; onPick: (a: Outcome, o?: { recallAt?: Date | null; note?: string | null }) => void }) {
  const presets = recallPresets()
  const [custom, setCustom] = useState('')
  const [other, setOther] = useState('')
  const title = kind === 'cancel' ? tx('Pourquoi annuler ?') : kind === 'unreachable' ? tx('Le client ne répond pas : rappeler quand ?') : tx('Rappeler le client quand ?')
  const action: Outcome = kind === 'cancel' ? 'cancel' : kind === 'unreachable' ? 'unreachable' : 'postpone'
  return (
    <div className="fixed inset-0 z-50 flex items-end bg-black/40" onClick={onClose}>
      <div role="dialog" aria-modal="true" className="mx-auto w-full max-w-lg rounded-t-3xl bg-background p-4" style={{ paddingBottom: 'calc(env(safe-area-inset-bottom) + 16px)' }} onClick={(e) => e.stopPropagation()}>
        <div className="mb-3 flex items-center justify-between">
          <p className="text-lg font-bold">{title}</p>
          <button type="button" onClick={onClose} aria-label={tx('Fermer')} className="flex h-10 w-10 items-center justify-center rounded-full bg-muted"><X size={18} /></button>
        </div>
        {kind === 'cancel'
          ? <div className="grid gap-2">
              {CANCEL_REASONS.map((r) => (
                <button key={r} type="button" onClick={() => onPick('cancel', { note: r })} className="h-13 min-h-12 rounded-xl border border-border bg-card px-4 text-start font-medium">{tx(r)}</button>
              ))}
              <div className="flex gap-2">
                <input value={other} onChange={(e) => setOther(e.target.value)} maxLength={200} placeholder={tx('Autre raison')} className="h-12 min-w-0 flex-1 rounded-xl border border-border bg-card px-3" />
                <button type="button" disabled={!other.trim()} onClick={() => onPick('cancel', { note: other.trim() })} className="h-12 rounded-xl bg-destructive px-4 font-semibold text-white disabled:opacity-40">{tx('Annuler')}</button>
              </div>
            </div>
          : <div className="grid gap-2">
              <div className="grid grid-cols-2 gap-2">
                {presets.map((p) => (
                  <button key={p.key} type="button" onClick={() => onPick(action, { recallAt: p.at })} className="h-14 rounded-xl border border-border bg-card font-semibold">{tx(PRESET_LABEL[p.key])}</button>
                ))}
              </div>
              <div className="flex gap-2">
                <input type="datetime-local" value={custom} onChange={(e) => setCustom(e.target.value)} className="h-12 min-w-0 flex-1 rounded-xl border border-border bg-card px-3" />
                <button type="button" disabled={!custom} onClick={() => onPick(action, { recallAt: new Date(custom) })} className="h-12 rounded-xl bg-brand px-4 font-semibold text-brand-foreground disabled:opacity-40">{tx('OK')}</button>
              </div>
              {kind === 'unreachable' && (
                <button type="button" onClick={() => onPick('unreachable', { recallAt: null })} className="h-12 rounded-xl text-sm font-medium text-muted-foreground underline">{tx('Sans heure de rappel')}</button>
              )}
            </div>}
      </div>
    </div>
  )
}

function EditForm({ o, onCancel, onSaved }: { o: OrderDetail; onCancel: () => void; onSaved: (d: OrderDetail) => void }) {
  const [name, setName] = useState(o.name)
  const [city, setCity] = useState(o.cityRaw || o.city)
  const [address, setAddress] = useState(o.address)
  const [busy, setBusy] = useState(false)
  async function save(e: React.FormEvent) {
    e.preventDefault()
    if (busy) return
    const body: { name?: string; address?: string; city?: string } = {}
    if (name.trim() && name.trim() !== o.name) body.name = name.trim()
    if (city.trim() && city.trim() !== (o.cityRaw || o.city)) body.city = city.trim()
    if (address.trim() && address.trim() !== o.address) body.address = address.trim()
    if (!Object.keys(body).length) { onCancel(); return }
    setBusy(true)
    try { onSaved(await confirmApi.edit(o.id, body)) }
    catch (err) { toast.error(err instanceof ApiError ? tx(err.message) : tx('Enregistrement impossible, réessayez.')); setBusy(false) }
  }
  const field = 'h-12 w-full rounded-xl border border-border bg-background px-3'
  return (
    <form onSubmit={save} className="space-y-2">
      <label className="block text-sm font-medium">{tx('Nom')}<input value={name} onChange={(e) => setName(e.target.value)} maxLength={80} className={field} /></label>
      <label className="block text-sm font-medium">{tx('Ville')}<input value={city} onChange={(e) => setCity(e.target.value)} maxLength={60} className={field} /></label>
      <label className="block text-sm font-medium">{tx('Adresse')}<textarea value={address} onChange={(e) => setAddress(e.target.value)} maxLength={200} rows={2} className="w-full rounded-xl border border-border bg-background px-3 py-2" /></label>
      <div className="flex gap-2 pt-1">
        <button type="button" onClick={onCancel} className="h-12 flex-1 rounded-xl border border-border font-semibold">{tx('Fermer')}</button>
        <button type="submit" disabled={busy} className="flex h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-brand font-semibold text-brand-foreground disabled:opacity-60">{busy && <Loader2 size={16} className="animate-spin" />}{tx('Enregistrer')}</button>
      </div>
    </form>
  )
}
