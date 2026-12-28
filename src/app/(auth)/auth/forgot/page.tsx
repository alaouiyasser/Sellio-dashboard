'use client'
// « Mot de passe oublié » (28 Dec 2026, founder's rule: the login is the WhatsApp number only, never an email).
// Accounts log in with their WhatsApp number and a password: no email reaches them, so the way back in is Sellio's
// support on WhatsApp (the team can send a login link from the founder console). Accounts created with Google have no
// password: they sign in with Google.
import { useEffect, useState } from 'react'
import { ArrowLeft, MessageCircle } from 'lucide-react'
import { primaryBtn } from '@/lib/auth-client'
import { AuthShell } from '@/components/auth/AuthShell'
import { supportWhatsapp } from '@/lib/support-whatsapp'
import { tx } from '@/lib/i18n'

export default function ForgotPage() {
  const [support, setSupport] = useState<string | null>(null)
  useEffect(() => { supportWhatsapp().then(setSupport).catch(() => {}) }, [])
  const text = encodeURIComponent(tx('Bonjour Sellio, j’ai oublié mon mot de passe.'))

  return (
    <AuthShell
      subtitle={tx('Mot de passe oublié ?')}
      footer={<button type="button" onClick={() => { window.location.href = '/login' }} className="inline-flex items-center gap-1 font-medium text-brand hover:underline"><ArrowLeft className="h-3.5 w-3.5 rtl:rotate-180" /> {tx('Retour à la connexion')}</button>}
    >
      <div className="flex flex-col gap-3">
        <p className="text-sm text-foreground">
          {tx('Écrivez au support Sellio sur WhatsApp depuis le numéro de votre compte : l’équipe vous aide à retrouver l’accès.')}
        </p>
        {support && (
          <a href={`https://wa.me/${support}?text=${text}`} target="_blank" rel="noopener noreferrer" className={`${primaryBtn} py-3`}>
            <MessageCircle className="h-4 w-4" /> {tx('Écrire au support sur WhatsApp')}
          </a>
        )}
        <p className="rounded-lg border border-border bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
          {tx('Compte créé avec Google ? Pas de mot de passe : connectez-vous avec Google.')}
        </p>
      </div>
    </AuthShell>
  )
}
