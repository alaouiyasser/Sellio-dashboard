'use client'

import CostTag, { useCostTag } from '@/components/billing/CostTag'
import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { Truck, AlertTriangle, Loader2 } from 'lucide-react'
import { fetchShipCarriers, shipOrder, shipFailed, carrierName, SHIP_ERROR_PREFIX, type ShipCarrier } from '@/lib/shipping-api'
import { pickCarrier, failedCarrier } from '@/lib/carrier-problems'
import CarrierProblemNotice from '@/components/integrations/CarrierProblemNotice'

import { tx } from '@/lib/i18n'
/**
 * "Envoyer au transporteur" — shown on a confirmed order that is not at a carrier yet.
 * The API guarantees one parcel per order (lock + already-shipped check), so the
 * button can't create duplicates even on double click.
 */
interface ShipOrder {
  id: string
  status?: string
  delivery_status?: string | null
  delivery_tracking_code?: string | null
}

export default function ShipPanel({ tenantId, order, onShipped }: {
  tenantId: string
  order: ShipOrder
  onShipped: () => void | Promise<void>
}) {
  const [carriers, setCarriers] = useState<ShipCarrier[] | null>(null)
  const [provider, setProvider] = useState('')
  // Modular billing: one push costs actions; without enough, the button gives way to « recharger ».
  const cost = useCostTag(1)
  const noActions = !!cost && !cost.enough
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    fetchShipCarriers(tenantId)
      .then((list) => {
        setCarriers(list)
        // The default carrier, unless it refuses the account right now and another one is fine.
        setProvider(pickCarrier(list))
      })
      .catch(() => setCarriers([]))
  }, [tenantId])

  const failed = shipFailed(order)
  const failure = failed ? String(order.delivery_status).slice(SHIP_ERROR_PREFIX.length).trim() : ''
  // Account problem of the selected carrier (no pickup address, key refused…): explained with the fix, before sending.
  const selected = carriers?.find((c) => c.provider === provider)
  const problem = selected?.problem
  const alternative = problem ? carriers?.find((c) => c.provider !== provider && !c.problem) : undefined
  // The last failure IS this account problem → one box (the steps), not the same thing twice.
  const failedAt = failed ? failedCarrier(order.delivery_status, SHIP_ERROR_PREFIX) : ''
  const failureIsProblem = !!problem && failedAt === provider
  // Failed at a carrier whose account has a known problem (another one is selected now).
  const failedAccount = failedAt && carriers?.find((c) => c.provider === failedAt)?.problem ? failedAt : ''

  async function send() {
    if (!provider || busy) return
    if (!confirm(tx("Créer le colis chez {0} pour cette commande ?", [carrierName(provider)]))) return
    setBusy(true)
    try {
      const r = await shipOrder(tenantId, order.id, provider)
      if (r.codePending) toast.warning(tx("Envoyé à {0}, mais le code du colis n’a pas encore été reçu. Vérifiez dans votre espace {0} avant tout renvoi.", [carrierName(r.provider)]))
      else toast.success(tx("Colis créé chez {0} — suivi {1}", [carrierName(r.provider), r.trackingCode]))
    } catch (e) {
      toast.error(e instanceof Error && e.message ? e.message : "Échec de l'envoi")
    } finally {
      setBusy(false)
      // The carrier may have just refused the account (or accepted it again): refresh its notice, keep the choice.
      fetchShipCarriers(tenantId).then(setCarriers).catch(() => {})
      await onShipped()          // refresh: shows the tracking number or the recorded error
    }
  }

  return (
    <div style={{ marginBottom: 24, paddingBottom: 24, borderBottom: '1px solid var(--border)' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 7, fontSize: 12, fontWeight: 700, color: 'var(--text)', marginBottom: 12 }}>
        <Truck size={14} strokeWidth={2.2} color="var(--brand)" /> {tx("Transporteur")}
      </div>

      {failed && !failureIsProblem && (
        <div style={{ marginBottom: 12, padding: 12, borderRadius: 10, background: 'color-mix(in srgb, var(--destructive) 10%, transparent)', border: '1px solid color-mix(in srgb, var(--destructive) 30%, transparent)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 700, color: 'var(--destructive)', marginBottom: 4 }}>
            <AlertTriangle size={14} strokeWidth={2.4} /> {tx("Pas encore chez le transporteur")}
          </div>
          <div style={{ fontSize: 12, color: 'var(--destructive)', lineHeight: 1.45 }}>{failure}</div>
          <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 6 }}>
            {failedAccount ? tx("Le problème vient du compte {0}, pas de la commande.", [carrierName(failedAccount)]) : tx("Corrigez l'information puis renvoyez.")}
          </div>
        </div>
      )}

      {carriers === null ? (
        <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{tx("Chargement…")}</div>
      ) : carriers.length === 0 ? (
        <div style={{ fontSize: 12, color: 'var(--text-muted)', lineHeight: 1.5 }}>
          {tx("Aucun transporteur avec API connecté.")}{' '}
          <a href="/livraison" style={{ color: 'var(--brand)', fontWeight: 600 }}>{tx("Connecter Ozon ou Ameex")}</a>
          {' '}{tx("— ou utilisez l'export Excel.")}
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {problem && (
            <CarrierProblemNotice problem={problem} carrier={carrierName(provider)} linkToSettings
              heading={failureIsProblem ? tx("Pas encore chez le transporteur") : undefined}
              alternative={alternative ? { label: tx("Envoyer plutôt avec {0}", [carrierName(alternative.provider)]), onClick: () => setProvider(alternative.provider) } : undefined} />
          )}
          {carriers.length > 1 && (
            <select value={provider} onChange={(e) => setProvider(e.target.value)} disabled={busy}
              style={{ padding: '9px 10px', borderRadius: 9, border: '1px solid var(--border)', background: 'var(--bg)', color: 'var(--text)', fontSize: 13 }}>
              {carriers.map((c) => (
                <option key={c.provider} value={c.provider}>{carrierName(c.provider)}{c.isDefault ? tx(" (par défaut)") : ''}</option>
              ))}
            </select>
          )}
          <button onClick={send} disabled={busy || !provider || noActions}
            style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, padding: '11px 14px', borderRadius: 10, border: 'none', cursor: busy ? 'wait' : 'pointer', background: 'var(--brand)', color: '#fff', fontSize: 13, fontWeight: 700, opacity: busy ? 0.7 : 1 }}>
            {busy ? <Loader2 size={15} className="animate-spin" /> : <Truck size={15} strokeWidth={2.4} />}
            {busy ? tx("Envoi…") : failed ? tx("Renvoyer à {0}", [carrierName(provider)]) : tx("Envoyer à {0}", [carrierName(provider)])}
            <CostTag />
          </button>
          {noActions && (
            <a href="/billing?recharge=actions" style={{ fontSize: 12, fontWeight: 600, color: 'var(--destructive)', textAlign: 'center' }}>{tx('Plus d’actions : recharger')}</a>
          )}
        </div>
      )}
    </div>
  )
}
