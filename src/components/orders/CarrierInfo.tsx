'use client'

import { AlertTriangle, Clock, Wallet, MessageSquare } from 'lucide-react'
import { carrierName } from '@/lib/shipping-api'
import { tx } from '@/lib/i18n'
import { fmtDateTime } from '@/lib/tz'

/**
 * What the carrier told Sellio beyond the status (Elite today): parcel code still pending, no news
 * for 72 h (tracking is webhook-only), paid by the carrier, courier notes. Renders nothing otherwise.
 */
interface CarrierOrder {
  delivery_provider?: string | null
  carrier_code_pending?: boolean | null
  carrier_silent_flagged_at?: string | null
  carrier_paid?: boolean | null
  carrier_paid_at?: string | null
  carrier_notes?: Array<{ id: string; text: string; author?: string; at?: string }> | null
}

const box = (tone: string): React.CSSProperties => ({
  display: 'flex', alignItems: 'flex-start', gap: 8, marginTop: 10, padding: '10px 14px', borderRadius: 10, fontSize: 12.5, lineHeight: 1.5,
  background: `color-mix(in srgb, ${tone} 8%, transparent)`, border: `1px solid color-mix(in srgb, ${tone} 25%, transparent)`, color: 'var(--text)',
})

export default function CarrierInfo({ order }: { order: CarrierOrder }) {
  const name = carrierName(order.delivery_provider ?? '')
  const notes = Array.isArray(order.carrier_notes) ? order.carrier_notes : []
  if (!order.carrier_code_pending && !order.carrier_silent_flagged_at && order.carrier_paid == null && !notes.length) return null
  return (
    <div>
      {order.carrier_code_pending && (
        <div style={box('var(--warning)')}>
          <AlertTriangle size={15} strokeWidth={1.8} color="var(--warning)" style={{ flexShrink: 0, marginTop: 2 }} />
          <span>{tx("Commande envoyée à {0}, mais le code du colis n’a pas encore été reçu. Ne la renvoyez pas : vérifiez dans votre espace {0}. Le support Sellio est prévenu.", [name])}</span>
        </div>
      )}
      {order.carrier_silent_flagged_at && (
        <div style={box('var(--destructive)')}>
          <Clock size={15} strokeWidth={1.8} color="var(--destructive)" style={{ flexShrink: 0, marginTop: 2 }} />
          <span>{tx("Aucune nouvelle de {0} depuis 72 h pour ce colis. Vérifiez que votre adresse de suivi est bien collée dans {0} (Livraison).", [name])}</span>
        </div>
      )}
      {order.carrier_paid != null && (
        <div style={box(order.carrier_paid ? 'var(--success)' : 'var(--text-muted)')}>
          <Wallet size={15} strokeWidth={1.8} style={{ flexShrink: 0, marginTop: 2 }} />
          <span>{order.carrier_paid
            ? tx("Montant encaissé marqué payé par {0}", [name]) + (order.carrier_paid_at ? ` · ${fmtDateTime(order.carrier_paid_at)}` : '')
            : tx("{0} a repassé ce colis en non payé", [name])}</span>
        </div>
      )}
      {notes.length > 0 && (
        <div style={{ ...box('var(--brand)'), flexDirection: 'column', gap: 6 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 700 }}><MessageSquare size={14} strokeWidth={1.8} /> {tx("Notes de {0}", [name])}</div>
          {notes.slice(-10).reverse().map((n) => (
            <div key={n.id}>
              <span>{n.text || '—'}</span>
              <span style={{ color: 'var(--text-muted)', marginInlineStart: 6, fontSize: 11.5 }}>
                {[n.author, n.at ? fmtDateTime(n.at) : null].filter(Boolean).join(' · ')}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
