'use client'
// « Lien de connexion » (26-27 Dec 2026): the founder sends a merchant his own link on WhatsApp after the call; it
// opens his account in the browser he uses, with no number or password (most sign-ups happen inside Instagram's own
// browser, whose session Safari or Chrome never see). The token is in the #fragment, so link previews never receive
// it, and it is spent only when the merchant presses the button. Sellio's own link (s1_…) works 7 days, once; on the
// phone that used it, opening it again goes straight to the dashboard. Rules: API modules/auth/login-link.ts.
import { useEffect, useState, useSyncExternalStore } from 'react'
import { Loader2 } from 'lucide-react'
import { API_BASE, primaryBtn } from '@/lib/auth-client'
import { AuthShell } from '@/components/auth/AuthShell'
import { loadAccounts, openWithLoginLink, type LinkResult } from '@/lib/account-switch'
import { linkToken, writeLastLogin } from '@/lib/session-policy'
import { createClient } from '@/lib/supabase'
import { tx } from '@/lib/i18n'

type State = 'checking' | 'ready' | 'opening' | Exclude<LinkResult, 'ok'> | 'elsewhere' | 'replaced'

const noop = () => () => {}
export default function LoginLinkPage() {
  const hash = useSyncExternalStore(noop, () => window.location.hash, () => null)
  const token = hash === null ? undefined : linkToken(hash)
  const [state, setState] = useState<State>('checking')
  // An account already open on this phone (the founder testing, or a second shop): say which, before he presses.
  const [openHere, setOpenHere] = useState<string | null>(null)

  useEffect(() => {
    if (!token) return
    let alive = true
    ;(async () => {
      const { data } = await createClient().auth.getSession().catch(() => ({ data: { session: null } }))
      const u = data.session?.user
      if (u && alive) {
        const saved = loadAccounts().find((a) => a.id === u.id)
        setOpenHere(saved?.label || (u.email && !u.email.endsWith('@phone.sellioagency.com') ? u.email : tx('un compte Sellio')))
      }
      if (!token.startsWith('s1_')) { if (alive) setState('ready'); return }
      // What the link is now (spends nothing): used on this phone → straight in, as the founder promised him.
      const r = await fetch(`${API_BASE}/api/auth/login-link/check`, {
        method: 'POST', headers: { 'Content-Type': 'application/json', ...(data.session ? { Authorization: `Bearer ${data.session.access_token}` } : {}) },
        body: JSON.stringify({ token }),
      }).then((x) => x.json() as Promise<{ state?: string; mine?: boolean }>).catch(() => null)
      if (!alive) return
      if (r?.state === 'used' && r.mine) { window.location.replace('/dashboard'); return }
      setState(r?.state === 'used' ? 'elsewhere' : r?.state === 'expired' ? 'expired' : r?.state === 'unknown' ? 'replaced' : 'ready')
    })()
    return () => { alive = false }
  }, [token])

  async function open() {
    if (!token || state === 'opening') return
    setState('opening')
    // The token leaves the address bar and the history before it is spent.
    window.history.replaceState(null, '', window.location.pathname)
    const r = await openWithLoginLink(token).catch(() => 'failed' as const)
    if (r !== 'ok') { setState(r === 'used' ? 'elsewhere' : r); return }
    const { data } = await createClient().auth.getUser()
    writeLastLogin('link', data.user?.id ?? null)
    window.location.replace('/dashboard')
  }

  const login = tx('Connectez-vous avec votre numéro WhatsApp ou votre email et votre mot de passe.')
  const problem: Partial<Record<State, string>> = {
    elsewhere: `${tx('Ce lien a déjà servi pour ouvrir votre compte sur un autre téléphone.')} ${login}`,
    expired: `${tx('Ce lien a expiré : il marche 7 jours.')} ${login} ${tx('Ou demandez un nouveau lien à l’équipe Sellio.')}`,
    replaced: `${tx('Ce lien a été remplacé par un plus récent.')} ${tx('Ouvrez le dernier lien reçu sur WhatsApp, ou connectez-vous avec votre numéro WhatsApp ou votre email et votre mot de passe.')}`,
    failed: tx('Ce lien a déjà servi ou a expiré. Connectez-vous avec votre numéro WhatsApp ou votre email et votre mot de passe, ou demandez un nouveau lien à l’équipe Sellio.'),
  }

  return (
    <AuthShell subtitle={tx('Votre compte Sellio')}>
      {hash === null || (token && state === 'checking') ? (
        <div className="flex justify-center py-6"><Loader2 className="h-5 w-5 animate-spin text-brand" /></div>
      ) : !token || problem[state] ? (
        <div className="flex flex-col gap-4 text-center">
          <p className="text-sm leading-relaxed text-muted-foreground">
            {token ? problem[state] : tx('Ce lien est incomplet. Ouvrez-le en entier depuis le message WhatsApp de l’équipe Sellio, ou connectez-vous avec votre numéro WhatsApp ou votre email et votre mot de passe.')}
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
          <p className="text-xs text-muted-foreground">{tx('Ensuite, votre dashboard est toujours sur app.sellioagency.com')}</p>
        </div>
      )}
    </AuthShell>
  )
}
