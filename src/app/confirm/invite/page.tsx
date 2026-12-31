'use client'

import { useEffect, useState } from 'react'
import { Loader2, Smartphone } from 'lucide-react'
import { createClient } from '@/lib/supabase'
import { confirmApi, ApiError } from '@/lib/confirm-api'
import { tx } from '@/lib/i18n'
import ConfirmLangToggle from '@/components/confirm/ConfirmLangToggle'

const MIN = 6

/**
 * The invite link a merchant sends on WhatsApp (/confirm/invite#<token>): the confirmatrice sees the shop and her
 * login number, chooses her password once, and is signed in. The token stays in the fragment (never in a log).
 */
export default function ConfirmInvitePage() {
  const [token, setToken] = useState<string | null>(null)
  const [info, setInfo] = useState<{ name: string; shop: string; phone: string } | null>(null)
  const [state, setState] = useState<'loading' | 'ready' | 'invalid'>('loading')
  const [password, setPassword] = useState('')
  const [again, setAgain] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const t = window.location.hash.replace(/^#/, '').trim()
    if (!t) { setState('invalid'); return }
    setToken(t)
    confirmApi.inviteInfo(t).then((i) => { setInfo(i); setState('ready') }).catch(() => setState('invalid'))
  }, [])

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (busy || !token) return
    if (password.length < MIN) { setError(tx('Mot de passe : {0} caractères au moins.', [MIN])); return }
    if (password !== again) { setError(tx('Les deux mots de passe ne sont pas les mêmes.')); return }
    setBusy(true); setError(null)
    try {
      const session = await confirmApi.acceptInvite(token, password)
      const { error: se } = await createClient().auth.setSession(session)
      if (se) throw se
      history.replaceState(null, '', '/confirm/invite')
      window.location.replace('/confirm')
    } catch (err) {
      setError(err instanceof ApiError ? tx(err.message) : tx('Connexion impossible, vérifiez votre réseau.'))
      setBusy(false)
    }
  }

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center px-6 py-10">
      <div className="mb-2 flex justify-end"><ConfirmLangToggle /></div>
      <div className="mb-6 text-center">
        <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-brand text-brand-foreground"><Smartphone size={30} /></div>
        <h1 className="text-2xl font-bold">Sellio Confirmation</h1>
      </div>
      {state === 'loading' && <div className="flex justify-center py-10"><Loader2 className="animate-spin text-muted-foreground" /></div>}
      {state === 'invalid' && (
        <p className="rounded-xl border border-border bg-card p-5 text-center">{tx('Lien invalide ou expiré. Demandez un nouveau lien au marchand.')}</p>
      )}
      {state === 'ready' && info && (
        <form onSubmit={submit} className="space-y-3">
          <div className="rounded-xl border border-border bg-card p-4">
            <p className="text-lg font-semibold">{tx('Bonjour {0}', [info.name])}</p>
            <p className="mt-1 text-sm text-muted-foreground">{tx('{0} vous ajoute à son équipe de confirmation.', [info.shop])}</p>
            <p className="mt-3 text-sm">{tx('Votre numéro de connexion')} : <b dir="ltr">{info.phone}</b></p>
          </div>
          <label className="block">
            <span className="mb-1 block text-sm font-medium">{tx('Choisissez un mot de passe')}</span>
            <input type="password" autoComplete="new-password" required minLength={MIN} value={password} onChange={(e) => setPassword(e.target.value)}
              className="h-14 w-full rounded-xl border border-border bg-card px-4 text-lg outline-none focus:border-brand focus:ring-2 focus:ring-brand/20" />
          </label>
          <label className="block">
            <span className="mb-1 block text-sm font-medium">{tx('Retapez le mot de passe')}</span>
            <input type="password" autoComplete="new-password" required minLength={MIN} value={again} onChange={(e) => setAgain(e.target.value)}
              className="h-14 w-full rounded-xl border border-border bg-card px-4 text-lg outline-none focus:border-brand focus:ring-2 focus:ring-brand/20" />
          </label>
          {error && <p role="alert" className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</p>}
          <button type="submit" disabled={busy} className="flex h-14 w-full items-center justify-center gap-2 rounded-xl bg-brand text-lg font-semibold text-brand-foreground disabled:opacity-60">
            {busy && <Loader2 size={20} className="animate-spin" />}{tx('Commencer')}
          </button>
        </form>
      )}
    </main>
  )
}
