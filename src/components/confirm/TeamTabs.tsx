'use client'

// The tabs of « Sellio Team » beyond the calls (founder, 20 Dec 2026), each behind its permission:
//   À emballer: confirmed orders already at the carrier. Scan the carrier's label (printed on the carrier's
//     platform; Sellio prints none), check the products, « Emballée » (2 minutes to « Défaire »).
//   Livraison (problems and parcels on the road) lives in DeliveryTab.tsx.
//   Retours: scan a returned parcel (« Colis reçu », the stock comes back as on the Retours page).
import { useCallback, useEffect, useState } from 'react'
import { ArrowLeft, Loader2, MapPin, Package, PackageCheck, RefreshCw, Undo2 } from 'lucide-react'
import { toast } from 'sonner'
import { tx } from '@/lib/i18n'
import { confirmApi, ApiError } from '@/lib/confirm-api'
import { money, since, type PackCard } from '@/lib/confirm'
import Badge from './Badge'
import ScanBox from './ScanBox'
import { ProductThumb } from '@/components/ui/ProductThumb'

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
                <ProductThumb src={i.image} size="lg" alt={i.name} className="bg-card" />
                <span className="min-w-0 flex-1"><b>{i.name}</b>{i.variant && <span className="block text-sm text-muted-foreground">{i.variant}</span>}</span>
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
                    <ProductThumb src={o.items.find((i) => i.image)?.image} size="sm" />
                    <div className="min-w-0 flex-1">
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
