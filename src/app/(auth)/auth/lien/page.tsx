'use client'
// « Lien de connexion » (26 Dec 2026): the founder sends a merchant his own link on WhatsApp after the call; it opens
// his account in the browser he uses, with no number or password (most sign-ups happen inside Instagram's own
// browser, whose session Safari or Chrome never see). The one-time token is in the #fragment, so link previews never
// receive it, and it is spent only when the merchant presses the button. Rules: API modules/auth/login-link.ts.
import { useEffect, useState, useSyncExternalStore } from 'react'
import { Loader2 } from 'lucide-react'
import { primaryBtn } from '@/lib/auth-client'
import { AuthShell } from '@/components/auth/AuthShell'
import { loadAccounts, openWithLoginLink } from '@/lib/account-switch'
import { linkToken, writeLastLogin } from '@/lib/session-policy'
import { createClient } from '@/lib/supabase'
import { tx } from '@/lib/i18n'

const noop = () => () => {}
export default function LoginLinkPage() {
  const hash = useSyncExternalStore(noop, () => window.location.hash, () => null)
  const [state, setState] = useState<'ready' | 'opening' | 'failed'>('ready')
  const token = hash === null ? undefined : linkToken(hash)
  // An account already open on this phone (the founder testing, or a second shop): say which, before he presses.
  const [openHere, setOpenHere] = useState<string | null>(null)
  useEffect(() => {
    createClient().auth.getSession().then(({ data }) => {
      const u = data.session?.user
      if (!u) return
      const saved = loadAccounts().find((a) => a.id === u.id)
      setOpenHere(saved?.label || (u.email && !u.email.endsWith('@phone.sellioagency.com') ? u.email : tx('un compte Sellio')))
    }).catch(() => {})
  }, [])

  async function open() {
    if (!token || state === 'opening') return
    setState('opening')
    // The token leaves the address bar and the history before it is spent.
    window.history.replaceState(null, '', window.location.pathname)
    const r = await openWithLoginLink(token).catch(() => 'failed' as const)
    if (r !== 'ok') { setState('failed'); return }
    const { data } = await createClient().auth.getUser()
    writeLastLogin('link', data.user?.id ?? null)
    window.location.replace('/dashboard')
  }

  return (
    <AuthShell subtitle={tx('Votre compte Sellio')}>
      {hash === null ? (
        <div className="flex justify-center py-6"><Loader2 className="h-5 w-5 animate-spin text-brand" /></div>
      ) : state === 'failed' || !token ? (
        <div className="flex flex-col gap-4 text-center">
          <p className="text-sm leading-relaxed text-muted-foreground">
            {token
              ? tx('Ce lien a déjà servi ou a expiré. Connectez-vous avec votre numéro WhatsApp ou votre email et votre mot de passe, ou demandez un nouveau lien à l’équipe Sellio.')
              : tx('Ce lien est incomplet. Ouvrez-le en entier depuis le message WhatsApp de l’équipe Sellio, ou connectez-vous avec votre numéro WhatsApp ou votre email et votre mot de passe.')}
          </p>
          <button type="button" onClick={() => { window.location.href = '/login' }} className={primaryBtn}>{tx('Se connecter')}</button>
        </div>
      ) : (
        <div className="flex flex-col gap-4 text-center">
          <p className="text-sm leading-relaxed text-muted-foreground">
            {tx('Ce lien ouvre votre compte sur ce téléphone, sans mot de passe. Il ne marche qu’une fois : ensuite, vous restez connecté ici.')}
          </p>
          {openHere && (
            <p className="rounded-xl border border-border bg-muted/40 px-3 py-2 text-xs leading-relaxed text-muted-foreground">
              {tx('Ce téléphone est déjà connecté à « {0} ». Si ce lien ouvre un autre compte, « {0} » reste disponible dans « Changer de compte ».', [openHere])}
            </p>
          )}
          <button type="button" onClick={open} disabled={state === 'opening'} className={primaryBtn}>
            {state === 'opening' ? <Loader2 className="h-4 w-4 animate-spin" /> : tx('Ouvrir mon compte Sellio')}
          </button>
        </div>
      )}
    </AuthShell>
  )
}
