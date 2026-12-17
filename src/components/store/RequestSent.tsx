'use client'
// Confirmation shown once the activation request is sent (store 'pending', or the Démarrage account's
// pending request): the merchant must SEE that it went through and what is left to do, instead of
// asking on WhatsApp whether it worked. The only thing left is to follow Sellio on Instagram (optional with
// the modular billing).
import { CheckCircle2 } from 'lucide-react'
import { tx } from '@/lib/i18n'
import { card, muted } from './ui'

export default function RequestSent({ instagramHandle, optional = false }: { instagramHandle: string | null; optional?: boolean }) {
  return (
    <div role="status" style={{ ...card, borderColor: 'var(--success)', textAlign: 'center', padding: '24px 18px' }}>
      <CheckCircle2 size={40} style={{ display: 'inline', color: 'var(--success)' }} />
      <div style={{ fontSize: 17, fontWeight: 700, color: 'var(--text)', marginTop: 8 }}>{tx('Demande d’activation envoyée')}</div>
      <p style={{ ...muted, marginTop: 6 }}>{tx('Notre équipe vérifie votre demande et active votre compte. Vous recevrez une notification dès que c’est fait.')}</p>
      {instagramHandle && (
        <p style={{ ...muted, marginTop: 10, color: 'var(--text)', fontWeight: 600 }}>
          {optional ? tx('Vous pouvez aussi suivre @{0} sur Instagram.', [instagramHandle]) : tx('Pour être activé, il suffit de suivre @{0} sur Instagram.', [instagramHandle])}
        </p>
      )}
    </div>
  )
}
