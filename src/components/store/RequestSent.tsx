'use client'
// Confirmation shown once the activation request is sent (store 'pending', or the Démarrage account's
// pending request): the merchant must SEE that it went through and what is left to do, instead of
// asking on WhatsApp whether it worked. The follow / WhatsApp buttons stay in the card below it.
import { CheckCircle2 } from 'lucide-react'
import { tx } from '@/lib/i18n'
import { card, muted } from './ui'

export default function RequestSent({ instagramHandle }: { instagramHandle: string | null }) {
  return (
    <div role="status" style={{ ...card, borderColor: 'var(--success)', textAlign: 'center', padding: '24px 18px' }}>
      <CheckCircle2 size={40} style={{ display: 'inline', color: 'var(--success)' }} />
      <div style={{ fontSize: 17, fontWeight: 700, color: 'var(--text)', marginTop: 8 }}>{tx('Demande d’activation envoyée')}</div>
      <p style={{ ...muted, marginTop: 6 }}>{tx('Notre équipe vérifie votre demande et active votre compte. Vous recevrez une notification dès que c’est fait.')}</p>
      {instagramHandle && (
        <p style={{ ...muted, marginTop: 10, color: 'var(--text)', fontWeight: 600 }}>
          {tx('Pour être activé, il suffit de suivre @{0} sur Instagram et d’envoyer la capture sur WhatsApp.', [instagramHandle])}
        </p>
      )}
    </div>
  )
}
