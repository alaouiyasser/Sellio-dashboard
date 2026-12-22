'use client'

// « Livraison » (founder, 22 Dec 2026): the parcels that need a follow-up call first, grouped by why (problem
// declared, the driver could not deliver, cancelled by the carrier, no news from the carrier), then the parcels on
// their way. On a parcel: call or WhatsApp the customer, note what he said, and a ready message to ask the carrier
// for a new try (carriers have no API for that: it is copied to their WhatsApp or agency).
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AlertTriangle, ArrowLeft, CheckCircle2, ChevronDown, Copy, Loader2, MapPin, MessageCircle, Phone, Search, Send, Truck, X } from 'lucide-react'
import { toast } from 'sonner'
import { tx } from '@/lib/i18n'
import { confirmApi, ApiError } from '@/lib/confirm-api'
import {
  FOLLOW_LABEL, PROBLEM_LABEL, carrierRelaunchText, matchesParcel, money, nextParcel, since, telHref, waHref,
  type DeliveryProblem, type FollowCard, type FollowOutcome,
} from '@/lib/confirm'
import Badge from './Badge'
import { ProductThumb } from '@/components/ui/ProductThumb'

const errText = (e: unknown, fallback: string) => (e instanceof ApiError ? tx(e.message) : tx(fallback))
const KINDS: DeliveryProblem[] = ['declared', 'attempt', 'carrier_cancel', 'stuck']
/** What the team can record after the call. « Nouvelle adresse » is a reached customer with the new address in the note. */
const RESULTS: { key: string; outcome: FollowOutcome; label: string; needsNote?: boolean; tone: string }[] = [
  { key: 'reached', outcome: 'reached', label: 'Joint : il attend le colis', tone: 'bg-success text-white' },
  { key: 'rescheduled', outcome: 'rescheduled', label: 'Nouvelle date', tone: 'border border-border bg-card' },
  { key: 'address', outcome: 'reached', label: 'Nouvelle adresse', needsNote: true, tone: 'border border-border bg-card' },
  { key: 'unreachable', outcome: 'unreachable', label: 'Ne répond pas', tone: 'border border-border bg-card' },
  { key: 'refused', outcome: 'refused', label: 'Refuse le colis', tone: 'bg-destructive text-white' },
]

export function DeliveryTab({ shop, onCount, focusId, onFocused }: { shop: string; onCount?: (n: number) => void; focusId?: string | null; onFocused?: () => void }) {
  const [list, setList] = useState<FollowCard[] | null>(null)
  const [open, setOpen] = useState<FollowCard | null>(null)
  const [showRoad, setShowRoad] = useState(false)
  const focusRef = useRef(focusId ?? null)
  const focusedRef = useRef(onFocused)
  useEffect(() => { focusedRef.current = onFocused; if (focusId) focusRef.current = focusId }, [focusId, onFocused])

  const load = useCallback(async () => {
    try {
      const orders = (await confirmApi.follow()).orders
      setList(orders)
      onCount?.(orders.filter((o) => o.problem || o.status === 'delivery_issue').length)
      // Opened from a « Problème de livraison » notification: straight to that parcel.
      if (focusRef.current) { const hit = orders.find((o) => o.id === focusRef.current); focusRef.current = null; focusedRef.current?.(); if (hit) setOpen(hit) }
    } catch (e) { toast.error(errText(e, 'Pas de connexion. Réessayez.')) }
  }, [onCount])
  useEffect(() => { void load() }, [load])

  const [q, setQ] = useState('')
  const found = useMemo(() => (list ?? []).filter((o) => matchesParcel(o, q)), [list, q])
  const problems = useMemo(() => found.filter((o) => o.problem || o.status === 'delivery_issue'), [found])
  const road = useMemo(() => found.filter((o) => !(o.problem || o.status === 'delivery_issue')), [found])

  // After a result: straight to the next problem parcel nobody called yet (« Suivant »), else back to the list.
  if (open) return <ParcelScreen o={open} shop={shop} onBack={() => setOpen(null)} onSaved={() => { setOpen(nextParcel(problems, open.id)); void load() }} />
  if (!list) return <div className="flex justify-center py-12"><Loader2 className="animate-spin text-muted-foreground" /></div>
  if (list.length === 0) {
    return (
      <div className="py-16 text-center">
        <Truck size={40} className="mx-auto text-muted-foreground" />
        <p className="mt-3 text-lg font-semibold">{tx('Aucun colis en livraison')}</p>
        <p className="mt-1 text-sm text-muted-foreground">{tx('Les colis envoyés au transporteur et leurs problèmes arrivent ici.')}</p>
      </div>
    )
  }

  return (
    <div className="space-y-5">
      {list.length > 6 && (
        <label className="flex h-12 items-center gap-2 rounded-xl border border-border bg-card px-3">
          <Search size={18} className="shrink-0 text-muted-foreground" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={tx('Nom, téléphone, ville ou tracking')} inputMode="search"
            className="h-full min-w-0 flex-1 bg-transparent text-base outline-none" />
          {q && <button type="button" onClick={() => setQ('')} aria-label={tx('Effacer')} className="text-muted-foreground"><X size={18} /></button>}
        </label>
      )}
      {q && found.length === 0 && <p className="py-6 text-center text-sm text-muted-foreground">{tx('Aucun colis ne correspond.')}</p>}
      {(!q || found.length > 0) && (problems.length === 0
        ? <p className="flex items-center gap-2 rounded-2xl border border-border bg-card p-3 text-sm"><CheckCircle2 size={18} className="text-success" />{tx('Aucun problème de livraison en ce moment.')}</p>
        : KINDS.map((k) => {
            const rows = problems.filter((o) => (o.problem ?? (o.status === 'delivery_issue' ? 'declared' : null)) === k)
            if (!rows.length) return null
            return (
              <section key={k}>
                <p className="mb-2 flex items-center gap-1.5 text-sm font-semibold"><AlertTriangle size={15} className={k === 'stuck' ? 'text-muted-foreground' : 'text-destructive'} />{tx(PROBLEM_LABEL[k])} · {rows.length}</p>
                <ul className="space-y-2">{rows.map((o) => <ParcelRow key={o.id} o={o} onOpen={() => setOpen(o)} />)}</ul>
              </section>
            )
          }))}
      {road.length > 0 && (
        <section>
          <button type="button" onClick={() => setShowRoad((v) => !v)} className="flex h-11 w-full items-center justify-between rounded-xl bg-muted px-3 text-sm font-semibold">
            <span className="flex items-center gap-1.5"><Truck size={15} />{tx('En route, sans problème · {0}', [road.length])}</span>
            <ChevronDown size={16} className={showRoad ? 'rotate-180' : ''} />
          </button>
          {(showRoad || !!q) && <ul className="mt-2 space-y-2">{road.map((o) => <ParcelRow key={o.id} o={o} onOpen={() => setOpen(o)} />)}</ul>}
        </section>
      )}
    </div>
  )
}

function ParcelRow({ o, onOpen }: { o: FollowCard; onOpen: () => void }) {
  return (
    <li>
      <button type="button" onClick={onOpen} className="w-full rounded-2xl border border-border bg-card p-3 text-start transition active:scale-[0.99]">
        <div className="flex items-start justify-between gap-2">
          <ProductThumb src={o.image} size="sm" />
          <div className="min-w-0 flex-1">
            <p className="truncate font-semibold">{o.name || tx('Client sans nom')}</p>
            <p className="mt-0.5 flex items-center gap-1 truncate text-xs text-muted-foreground"><MapPin size={12} className="shrink-0" />{o.city || '—'}{o.carrier ? ` · ${o.carrier}` : ''}</p>
          </div>
          <p className="shrink-0 font-bold" dir="ltr">{money(o.total, o.currency)}</p>
        </div>
        {o.deliveryStatus && <p className="mt-1 truncate text-sm">{o.deliveryStatus}</p>}
        <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs">
          {o.days != null && <Badge tone={o.days >= 5 ? 'danger' : 'muted'}>{tx('{0} j en livraison', [o.days])}</Badge>}
          {o.lastCall
            ? <Badge tone="success"><CheckCircle2 size={12} />{tx(FOLLOW_LABEL[o.lastCall.outcome])} · {tx('il y a {0}', [since(o.lastCall.at)])}</Badge>
            : o.problem && <Badge tone="warning">{tx('Pas encore appelé')}</Badge>}
        </div>
      </button>
    </li>
  )
}

function ParcelScreen({ o, shop, onBack, onSaved }: { o: FollowCard; shop: string; onBack: () => void; onSaved: () => void }) {
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState<string | null>(null)
  const wa = waHref(o.phone, tx('Salam {0}, c’est {1} : votre commande est chez le livreur. Quand est-ce qu’il peut vous la livrer ?', [o.name.split(' ')[0] || '', shop]))
  const relaunch = carrierRelaunchText(o, note)

  async function save(r: (typeof RESULTS)[number]) {
    if (r.needsNote && !note.trim()) { toast.error(tx('Écrivez la nouvelle adresse dans la note.')); return }
    setBusy(r.key)
    const text = r.key === 'address' ? `${tx('Nouvelle adresse')} : ${note.trim()}` : note.trim() || undefined
    try { await confirmApi.followCall(o.id, r.outcome, text); toast.success(tx('Enregistré')); onSaved() }
    catch (e) { toast.error(errText(e, 'Action impossible, réessayez.')) }
    finally { setBusy(null) }
  }
  async function copy() {
    try { await navigator.clipboard.writeText(relaunch); toast.success(tx('Message copié')) } catch { toast.error(tx('Copie impossible')) }
  }

  return (
    <div className="space-y-3">
      <button type="button" onClick={onBack} className="flex h-10 items-center gap-1 text-sm font-semibold text-muted-foreground"><ArrowLeft size={16} className="rtl:rotate-180" />{tx('Retour')}</button>
      <section className="rounded-2xl border border-border bg-card p-4">
        {o.problem && <Badge tone={o.problem === 'stuck' ? 'warning' : 'danger'}><AlertTriangle size={12} />{tx(PROBLEM_LABEL[o.problem])}</Badge>}
        <p className="mt-2 text-lg font-bold">{o.name || tx('Client sans nom')}</p>
        <p className="text-sm text-muted-foreground" dir="ltr">{o.phone}</p>
        <p className="mt-1 flex items-center gap-1 text-sm text-muted-foreground"><MapPin size={14} />{o.city || '—'}</p>
        <p className="mt-1 flex items-center gap-1 text-sm"><Truck size={14} />{o.deliveryStatus || tx('En livraison')}{o.carrier ? ` · ${o.carrier}` : ''}</p>
        {o.tracking && <p className="mt-1 text-xs text-muted-foreground" dir="ltr">{tx('Tracking')} : {o.tracking}</p>}
        <div className="mt-3 flex items-center gap-3">
          <ProductThumb src={o.image} size="lg" alt={o.products} />
          <p className="min-w-0 flex-1 text-sm">{o.products} · <b dir="ltr">{money(o.total, o.currency)}</b></p>
        </div>
        {o.lastCall && <p className="mt-2 text-xs text-muted-foreground">{tx('Dernier appel')} : {tx(FOLLOW_LABEL[o.lastCall.outcome])} · {tx('il y a {0}', [since(o.lastCall.at)])}{o.lastCall.note ? ` · ${o.lastCall.note}` : ''}</p>}
        <div className="mt-4 grid grid-cols-2 gap-2">
          <a href={telHref(o.phone)} className="flex h-14 items-center justify-center gap-2 rounded-xl bg-brand text-lg font-semibold text-brand-foreground"><Phone size={20} />{tx('Appeler')}</a>
          {wa ? <a href={wa} target="_blank" rel="noopener noreferrer" className="flex h-14 items-center justify-center gap-2 rounded-xl bg-[#25D366] text-lg font-semibold text-white"><MessageCircle size={20} />WhatsApp</a>
            : <span className="flex h-14 items-center justify-center rounded-xl bg-muted text-sm text-muted-foreground">{tx('Numéro invalide')}</span>}
        </div>
      </section>
      <label className="block text-sm font-medium">{tx('Note (nouvelle adresse, date, ce que dit le client)')}
        <textarea value={note} onChange={(e) => setNote(e.target.value)} maxLength={400} rows={2} className="mt-1 w-full rounded-xl border border-border bg-background p-3" />
      </label>
      <div className="grid grid-cols-2 gap-2">
        {RESULTS.map((r) => (
          <button key={r.key} type="button" disabled={!!busy} onClick={() => save(r)}
            className={`flex min-h-14 items-center justify-center gap-1.5 rounded-xl px-2 text-sm font-semibold disabled:opacity-60 ${r.tone} ${r.key === 'reached' ? 'col-span-2' : ''}`}>
            {busy === r.key && <Loader2 size={15} className="animate-spin" />}{tx(r.label)}
          </button>
        ))}
      </div>
      <section className="rounded-2xl border border-border bg-card p-4">
        <p className="font-semibold">{tx('Relancer le transporteur')}</p>
        <p className="mt-1 text-xs text-muted-foreground">{tx('Les transporteurs n’ont pas de bouton pour ça : copiez ce message vers leur WhatsApp ou l’agence.')}</p>
        <pre className="mt-2 whitespace-pre-wrap rounded-xl bg-muted p-3 text-xs" dir="ltr">{relaunch}</pre>
        <div className="mt-2 grid grid-cols-2 gap-2">
          <button type="button" onClick={copy} className="flex h-12 items-center justify-center gap-2 rounded-xl border border-border bg-card text-sm font-semibold"><Copy size={16} />{tx('Copier')}</button>
          <a href={`https://wa.me/?text=${encodeURIComponent(relaunch)}`} target="_blank" rel="noopener noreferrer" className="flex h-12 items-center justify-center gap-2 rounded-xl border border-border bg-card text-sm font-semibold"><Send size={16} />{tx('Partager')}</a>
        </div>
      </section>
    </div>
  )
}
