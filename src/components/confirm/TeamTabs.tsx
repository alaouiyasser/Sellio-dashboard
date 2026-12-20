'use client'

// The tabs of « Sellio Team » beyond the calls (founder, 20 Dec 2026), each behind its permission:
//   À emballer: confirmed orders already at the carrier. Scan the carrier's label (printed on the carrier's
//     platform; Sellio prints none), check the products, « Emballée » (2 minutes to « Défaire »).
//   Suivi: parcels out for delivery and delivery problems; call the customer, note what he said.
//   Retours: scan a returned parcel (« Colis reçu », the stock comes back as on the Retours page).
import { useCallback, useEffect, useState } from 'react'
import { ArrowLeft, CheckCircle2, Loader2, MapPin, MessageCircle, Package, PackageCheck, Phone, RefreshCw, Truck, Undo2 } from 'lucide-react'
import { toast } from 'sonner'
import { tx } from '@/lib/i18n'
import { confirmApi, ApiError } from '@/lib/confirm-api'
import { FOLLOW_LABEL, FOLLOW_OUTCOMES, money, since, telHref, waHref, type FollowCard, type FollowOutcome, type PackCard } from '@/lib/confirm'
import Badge from './Badge'
import ScanBox from './ScanBox'

const errText = (e: unknown, fallback: string) => (e instanceof ApiError ? tx(e.message) : tx(fallback))

// ─── À emballer ────────────────────────────────────────────────────────────────────────────────────────────────

export function PackTab({ onCount }: { onCount?: (n: number) => void }) {
  const [list, setList] = useState<PackCard[] | null>(null)
  const [open, setOpen] = useState<PackCard | null>(null)
  const [busy, setBusy] = useState(false)
  const [last, setLast] = useState<{ id: string; name: string; until: number } | null>(null)

  const load = useCallback(async () => {
    try { const r = await confirmApi.pack(); setList(r.orders); onCount?.(r.orders.length) }
    catch (e) { toast.error(errText(e, 'Pas de connexion. Réessayez.')) }
  }, [onCount])
  useEffect(() => { void load() }, [load])

  async function scan(code: string) {
    setBusy(true)
    try {
      const r = await confirmApi.packScan(code)
      if (r.already) toast.message(tx('Déjà emballée : {0}', [r.order.name || tx('Client sans nom')]))
      else { navigator.vibrate?.(40); setOpen(r.order) }
    } catch (e) { navigator.vibrate?.([80, 60, 80]); toast.error(errText(e, 'Scan impossible, réessayez.')) }
    finally { setBusy(false) }
  }

  async function packed(o: PackCard) {
    setBusy(true)
    try {
      await confirmApi.packed(o.id)
      toast.success(tx('Emballée : {0}', [o.name || tx('Client sans nom')]))
      setLast({ id: o.id, name: o.name, until: Date.now() + 120_000 })
      setOpen(null)
      void load()
    } catch (e) { toast.error(errText(e, 'Action impossible, réessayez.')) }
    finally { setBusy(false) }
  }

  async function undo() {
    if (!last) return
    try { await confirmApi.unpack(last.id); toast.success(tx('Remis à emballer')); setLast(null); void load() }
    catch (e) { toast.error(errText(e, 'Action impossible, réessayez.')); setLast(null) }
  }

  if (open) {
    return (
      <div className="space-y-3">
        <button type="button" onClick={() => setOpen(null)} className="flex h-10 items-center gap-1 text-sm font-semibold text-muted-foreground"><ArrowLeft size={16} className="rtl:rotate-180" />{tx('Retour')}</button>
        <section className="rounded-2xl border border-border bg-card p-4">
          <p className="text-lg font-bold">{open.name || tx('Client sans nom')}</p>
          <p className="flex items-center gap-1 text-sm text-muted-foreground"><MapPin size={13} />{open.city || '—'}</p>
          <p className="mt-1 font-mono text-xs text-muted-foreground" dir="ltr">{open.carrier ?? ''} · {open.tracking ?? ''}</p>
          <ul className="mt-4 space-y-2">
            {open.items.map((i, k) => (
              <li key={k} className="flex items-center justify-between gap-3 rounded-xl bg-muted p-3">
                <span className="min-w-0"><b>{i.name}</b>{i.variant && <span className="block text-sm text-muted-foreground">{i.variant}</span>}</span>
                <span className="shrink-0 text-2xl font-bold">×{i.quantity}</span>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-sm text-muted-foreground">{tx('Montant à encaisser par le livreur')} : <b className="text-foreground" dir="ltr">{money(open.total, open.currency)}</b></p>
        </section>
        <button type="button" disabled={busy} onClick={() => packed(open)} className="flex h-14 w-full items-center justify-center gap-2 rounded-xl bg-success text-lg font-semibold text-white disabled:opacity-60">
          {busy ? <Loader2 size={18} className="animate-spin" /> : <PackageCheck size={20} />}{tx('Emballée')}
        </button>
      </div>
    )
  }

  return (
    <div className="space-y-3">
      <ScanBox onCode={scan} busy={busy} label={tx('Scanner l’étiquette du transporteur')} />
      <p className="text-xs text-muted-foreground">{tx('Imprimez les étiquettes sur la plateforme du transporteur, puis scannez chaque colis ici.')}</p>
      {last && last.until > Date.now() && (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-border bg-card p-3 text-sm">
          <span>{tx('Emballée : {0}', [last.name || tx('Client sans nom')])}</span>
          <button type="button" onClick={undo} className="flex h-9 items-center gap-1 rounded-lg border border-border px-3 font-semibold"><Undo2 size={15} />{tx('Défaire')}</button>
        </div>
      )}
      {!list ? <div className="flex justify-center py-12"><Loader2 className="animate-spin text-muted-foreground" /></div>
        : list.length === 0 ? <EmptyBox icon={<Package size={40} />} title={tx('Rien à emballer')} hint={tx('Les commandes confirmées et envoyées au transporteur arrivent ici.')} />
        : <ul className="space-y-2">
            {list.map((o) => (
              <li key={o.id}>
                <button type="button" onClick={() => setOpen(o)} className="w-full rounded-2xl border border-border bg-card p-3 text-start">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate font-semibold">{o.name || tx('Client sans nom')}</p>
                      <p className="truncate text-xs text-muted-foreground">{o.city || '—'} · {o.carrier ?? ''}</p>
                    </div>
                    <Badge tone="muted">{tx('il y a {0}', [since(o.createdAt)])}</Badge>
                  </div>
                  <p className="mt-1 line-clamp-2 text-sm">{o.items.map((i) => `${i.name}${i.quantity > 1 ? ` ×${i.quantity}` : ''}`).join(', ')}</p>
                </button>
              </li>
            ))}
          </ul>}
      <button type="button" onClick={() => load()} className="mx-auto flex h-10 items-center gap-1.5 text-sm font-semibold text-muted-foreground"><RefreshCw size={15} />{tx('Actualiser')}</button>
    </div>
  )
}

// ─── Suivi ─────────────────────────────────────────────────────────────────────────────────────────────────────

export function FollowTab({ shop }: { shop: string }) {
  const [list, setList] = useState<FollowCard[] | null>(null)
  const [open, setOpen] = useState<FollowCard | null>(null)
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState<FollowOutcome | null>(null)

  const load = useCallback(async () => {
    try { setList((await confirmApi.follow()).orders) } catch (e) { toast.error(errText(e, 'Pas de connexion. Réessayez.')) }
  }, [])
  useEffect(() => { void load() }, [load])

  async function save(o: FollowCard, outcome: FollowOutcome) {
    setBusy(outcome)
    try { await confirmApi.followCall(o.id, outcome, note.trim() || undefined); toast.success(tx('Enregistré')); setOpen(null); setNote(''); void load() }
    catch (e) { toast.error(errText(e, 'Action impossible, réessayez.')) }
    finally { setBusy(null) }
  }

  if (open) {
    const wa = waHref(open.phone, tx('Salam {0}, c’est {1} : votre commande est chez le livreur, il va vous appeler.', [open.name.split(' ')[0] || '', shop]))
    return (
      <div className="space-y-3">
        <button type="button" onClick={() => { setOpen(null); setNote('') }} className="flex h-10 items-center gap-1 text-sm font-semibold text-muted-foreground"><ArrowLeft size={16} className="rtl:rotate-180" />{tx('Retour')}</button>
        <section className="rounded-2xl border border-border bg-card p-4">
          <p className="text-lg font-bold">{open.name || tx('Client sans nom')}</p>
          <p className="text-sm text-muted-foreground" dir="ltr">{open.phone}</p>
          <p className="mt-1 flex items-center gap-1 text-sm text-muted-foreground"><Truck size={14} />{open.deliveryStatus || tx(open.status === 'delivery_issue' ? 'Problème de livraison' : 'En livraison')}</p>
          <p className="mt-2 text-sm">{open.products} · <b dir="ltr">{money(open.total, open.currency)}</b></p>
          <div className="mt-4 grid grid-cols-2 gap-2">
            <a href={telHref(open.phone)} className="flex h-14 items-center justify-center gap-2 rounded-xl bg-brand text-lg font-semibold text-brand-foreground"><Phone size={20} />{tx('Appeler')}</a>
            {wa ? <a href={wa} target="_blank" rel="noopener noreferrer" className="flex h-14 items-center justify-center gap-2 rounded-xl bg-[#25D366] text-lg font-semibold text-white"><MessageCircle size={20} />WhatsApp</a>
              : <span className="flex h-14 items-center justify-center rounded-xl bg-muted text-sm text-muted-foreground">{tx('Numéro invalide')}</span>}
          </div>
        </section>
        <label className="block text-sm font-medium">{tx('Note (facultatif)')}
          <textarea value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} rows={2} className="mt-1 w-full rounded-xl border border-border bg-background p-3" />
        </label>
        <div className="grid grid-cols-2 gap-2">
          {FOLLOW_OUTCOMES.map((k) => (
            <button key={k} type="button" disabled={!!busy} onClick={() => save(open, k)}
              className={`flex min-h-14 items-center justify-center gap-1.5 rounded-xl px-2 text-sm font-semibold disabled:opacity-60 ${k === 'reached' ? 'bg-success text-white' : k === 'refused' ? 'bg-destructive text-white' : 'border border-border bg-card'}`}>
              {busy === k && <Loader2 size={15} className="animate-spin" />}{tx(FOLLOW_LABEL[k])}
            </button>
          ))}
        </div>
      </div>
    )
  }

  return !list ? <div className="flex justify-center py-12"><Loader2 className="animate-spin text-muted-foreground" /></div>
    : list.length === 0 ? <EmptyBox icon={<Truck size={40} />} title={tx('Aucun colis à suivre')} hint={tx('Les colis en livraison et les problèmes de livraison arrivent ici.')} />
    : <ul className="space-y-2">
        {list.map((o) => (
          <li key={o.id}>
            <button type="button" onClick={() => setOpen(o)} className="w-full rounded-2xl border border-border bg-card p-3 text-start">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate font-semibold">{o.name || tx('Client sans nom')}</p>
                  <p className="truncate text-xs text-muted-foreground">{o.city || '—'} · {o.deliveryStatus || o.carrier || ''}</p>
                </div>
                {o.status === 'delivery_issue' ? <Badge tone="danger">{tx('Problème')}</Badge> : <Badge tone="muted">{tx('il y a {0}', [since(o.since)])}</Badge>}
              </div>
              {o.lastCall && <p className="mt-1 text-xs text-muted-foreground"><CheckCircle2 size={12} className="me-1 inline" />{tx(FOLLOW_LABEL[o.lastCall.outcome])} · {tx('il y a {0}', [since(o.lastCall.at)])}</p>}
            </button>
          </li>
        ))}
      </ul>
}

// ─── Retours ───────────────────────────────────────────────────────────────────────────────────────────────────

export function ReturnsTab() {
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState<Array<{ name: string; restored: number; already: boolean; at: number }>>([])
  async function scan(code: string) {
    setBusy(true)
    try {
      const r = await confirmApi.returnScan(code)
      navigator.vibrate?.(40)
      setDone((d) => [{ name: r.order?.customerName || r.order?.ref || code, restored: r.restored ?? 0, already: r.already, at: Date.now() }, ...d].slice(0, 20))
      toast.success(r.already ? tx('Déjà reçu') : tx('Colis reçu'))
    } catch (e) { navigator.vibrate?.([80, 60, 80]); toast.error(errText(e, 'Scan impossible, réessayez.')) }
    finally { setBusy(false) }
  }
  return (
    <div className="space-y-3">
      <ScanBox onCode={scan} busy={busy} label={tx('Scanner un colis retourné')} />
      {done.length === 0
        ? <EmptyBox icon={<PackageCheck size={40} />} title={tx('Scannez les colis revenus')} hint={tx('Chaque colis scanné est marqué « Colis reçu » et son stock revient.')} />
        : <ul className="space-y-2">
            {done.map((d, i) => (
              <li key={`${d.at}-${i}`} className="flex items-center justify-between gap-2 rounded-xl border border-border bg-card p-3 text-sm">
                <span className="truncate">{d.name}</span>
                <Badge tone={d.already ? 'muted' : 'success'}>{d.already ? tx('Déjà reçu') : d.restored ? tx('Reçu, stock +{0}', [d.restored]) : tx('Colis reçu')}</Badge>
              </li>
            ))}
          </ul>}
    </div>
  )
}

function EmptyBox({ icon, title, hint }: { icon: React.ReactNode; title: string; hint: string }) {
  return (
    <div className="py-12 text-center">
      <div className="mx-auto w-fit text-muted-foreground">{icon}</div>
      <p className="mt-3 text-lg font-semibold">{title}</p>
      <p className="mt-1 text-sm text-muted-foreground">{hint}</p>
    </div>
  )
}
