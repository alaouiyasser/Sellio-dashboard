'use client'
// « Upsell » (founder, 22 Dec 2026): the orders whose product has one of the merchant's « Offres », to call and
// propose. « Accepté » adds the offer to the order (quantity and total change), « Refusé » records it. Only orders
// not at the carrier yet.
import { useCallback, useEffect, useState } from 'react'
import { Check, Gift, Loader2, MessageCircle, Phone, RefreshCw, X } from 'lucide-react'
import { toast } from 'sonner'
import { tx } from '@/lib/i18n'
import { confirmApi, ApiError } from '@/lib/confirm-api'
import { money, telHref, upsellWaText, waHref, type UpsellCard } from '@/lib/confirm'
import { ProductThumb } from '@/components/ui/ProductThumb'

export function UpsellTab({ shop, onCount, onOpenOrder }: { shop: string; onCount?: (n: number) => void; onOpenOrder?: (id: string) => void }) {
  const [list, setList] = useState<UpsellCard[] | null>(null)
  const [offers, setOffers] = useState<number | null>(null)
  const [busy, setBusy] = useState<string | null>(null)

  const load = useCallback(async () => {
    try { const r = await confirmApi.upsell(); setList(r.orders); setOffers(r.offers); onCount?.(r.orders.length) }
    catch (e) { setList((l) => l ?? []); toast.error(e instanceof ApiError ? tx(e.message) : tx('Pas de connexion. Réessayez.')) }
  }, [onCount])
  useEffect(() => { void load() }, [load])

  async function result(u: UpsellCard, accepted: boolean) {
    if (busy) return
    setBusy(u.id)
    try {
      const r = await confirmApi.upsellResult(u.id, accepted)
      setList((l) => (l ?? []).filter((x) => x.id !== u.id))
      onCount?.(Math.max(0, (list?.length ?? 1) - 1))
      if (accepted) {
        toast.success(tx('Offre ajoutée : nouveau total {0}', [money(r.total, u.currency)]))
        if (u.status !== 'confirmed') toast.message(tx('Pensez à confirmer la commande de {0}.', [u.name || tx('Client sans nom')]), onOpenOrder ? { action: { label: tx('Ouvrir'), onClick: () => onOpenOrder(u.id) } } : undefined)
      } else toast.message(tx('Refus enregistré'))
    } catch (e) { toast.error(e instanceof ApiError ? tx(e.message) : tx('Action impossible, réessayez.')); void load() }
    finally { setBusy(null) }
  }

  if (!list) return <div className="flex justify-center py-12"><Loader2 className="animate-spin text-muted-foreground" /></div>
  if (offers === 0) {
    return (
      <div className="py-12 text-center">
        <Gift size={40} className="mx-auto text-muted-foreground" />
        <p className="mt-3 text-lg font-semibold">{tx('Aucune offre active')}</p>
        <p className="mt-1 text-sm text-muted-foreground">{tx('Créez une offre dans Offres sur le tableau de bord : les commandes de ses produits arrivent ici.')}</p>
      </div>
    )
  }
  if (list.length === 0) {
    return (
      <div className="py-12 text-center">
        <Gift size={40} className="mx-auto text-muted-foreground" />
        <p className="mt-3 text-lg font-semibold">{tx('Rien à proposer pour le moment')}</p>
        <p className="mt-1 text-sm text-muted-foreground">{tx('Les commandes des produits avec une offre, pas encore chez le transporteur, arrivent ici.')}</p>
        <button type="button" onClick={() => void load()} className="mx-auto mt-4 flex h-10 items-center gap-1.5 text-sm font-semibold text-muted-foreground"><RefreshCw size={15} />{tx('Actualiser')}</button>
      </div>
    )
  }
  return (
    <ul className="space-y-2">
      {list.map((u) => {
        const wa = waHref(u.phone, upsellWaText(u.name, shop, u))
        return (
          <li key={u.id} className="rounded-2xl border border-border bg-card p-3">
            <div className="flex items-start gap-3">
              <ProductThumb src={u.image} alt={u.product} />
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold">{u.name || tx('Client sans nom')}</p>
                <p className="truncate text-xs text-muted-foreground">{u.city || '—'} · {u.quantity > 1 ? `${u.quantity} × ` : ''}{u.product}</p>
              </div>
              <p className="shrink-0 font-bold" dir="ltr">{money(u.total, u.currency)}</p>
            </div>
            <div className="mt-2 rounded-xl bg-brand/5 p-2.5 text-sm">
              <p className="flex items-center gap-1.5 font-semibold"><Gift size={15} className="text-brand" />
                {tx('+{0} pour {1} (au lieu de {2})', [u.offer.extraQty, money(u.offer.extra, u.currency), money(u.offer.normal, u.currency)])}</p>
              <p className="mt-0.5 text-muted-foreground">{tx('Nouveau total : {0}', [money(u.offer.newTotal, u.currency)])}</p>
            </div>
            <div className="mt-2 grid grid-cols-2 gap-2">
              <a href={telHref(u.phone)} className="flex h-11 items-center justify-center gap-1.5 rounded-xl border border-border font-semibold"><Phone size={16} />{tx('Appeler')}</a>
              {wa ? <a href={wa} target="_blank" rel="noopener noreferrer" className="flex h-11 items-center justify-center gap-1.5 rounded-xl border border-border font-semibold"><MessageCircle size={16} />WhatsApp</a>
                : <span className="flex h-11 items-center justify-center rounded-xl bg-muted text-sm text-muted-foreground">{tx('Numéro invalide')}</span>}
              <button type="button" disabled={busy === u.id} onClick={() => result(u, false)} className="flex h-11 items-center justify-center gap-1.5 rounded-xl border border-border font-semibold disabled:opacity-60"><X size={16} />{tx('Refusé')}</button>
              <button type="button" disabled={busy === u.id} onClick={() => result(u, true)} className="flex h-11 items-center justify-center gap-1.5 rounded-xl bg-success font-semibold text-white disabled:opacity-60">
                {busy === u.id ? <Loader2 size={16} className="animate-spin" /> : <Check size={16} />}{tx('Accepté')}</button>
            </div>
          </li>
        )
      })}
    </ul>
  )
}
