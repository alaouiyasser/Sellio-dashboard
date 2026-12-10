'use client'
// Required step before the activation (10 Dec 2026): a delivery company connected. Sellio only activates
// merchants who really ship. « Je n'ai pas compris » opens WhatsApp Business with a ready message.
import Link from 'next/link'
import { CheckCircle2, MessageCircle, Truck } from 'lucide-react'
import { carrierHelpLink } from '@/lib/store-api'
import { tx } from '@/lib/i18n'
import { btn, card, muted } from './ui'

export default function CarrierRequired({ connected, supportWhatsapp }: { connected: boolean | undefined; supportWhatsapp: string | null }) {
  if (connected === undefined) return null          // older API: no such step
  if (connected) {
    return (
      <div style={{ ...card, display: 'flex', alignItems: 'center', gap: 8, color: 'var(--success)', fontWeight: 700, fontSize: 14 }}>
        <CheckCircle2 size={18} /> {tx('Société de livraison connectée')}
      </div>
    )
  }
  const help = carrierHelpLink(supportWhatsapp)
  return (
    <div style={{ ...card, borderColor: 'var(--warning)' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700, fontSize: 14, color: 'var(--text)' }}>
        <Truck size={18} color="var(--warning)" /> {tx('Étape obligatoire : votre société de livraison')}
      </div>
      <p style={{ ...muted, marginTop: 6 }}>{tx('Connectez la société qui livre vos commandes. Sans elle, l’activation n’est pas possible.')}</p>
      <div style={{ display: 'flex', gap: 8, marginTop: 12, flexWrap: 'wrap' }}>
        <Link href="/livraison" style={{ ...btn('primary'), textDecoration: 'none' }}><Truck size={14} /> {tx('Choisir ma société de livraison')}</Link>
        {help && (
          <a href={help} target="_blank" rel="noreferrer" style={{ ...btn('ghost'), textDecoration: 'none' }}>
            <MessageCircle size={14} /> {tx('Je n’ai pas compris : écrivez-nous')}
          </a>
        )}
      </div>
    </div>
  )
}
