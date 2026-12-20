'use client'

import { useState } from 'react'
import { Loader2, Smartphone } from 'lucide-react'
import { createClient } from '@/lib/supabase'
import { confirmApi, ApiError } from '@/lib/confirm-api'
import { tx } from '@/lib/i18n'
import ConfirmLangToggle from '@/components/confirm/ConfirmLangToggle'
import { rememberConfirmApp } from '@/lib/after-login'

/** A confirmatrice logs in with her phone number and the password she chose from her invite link. */
export default function ConfirmLoginPage() {
  const [phone, setPhone] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (busy) return
    setBusy(true); setError(null)
    try {
      const session = await confirmApi.login(phone, password)
      const { error: se } = await createClient().auth.setSession(session)
      if (se) throw se
      window.location.replace('/confirm')
    } catch (err) {
      setError(err instanceof ApiError ? tx(err.message) : tx('Connexion impossible, vérifiez votre réseau.'))
      setBusy(false)
    }
  }

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center px-6 py-10">
      <div className="mb-2 flex justify-end"><ConfirmLangToggle /></div>
      <div className="mb-8 text-center">
        <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-brand text-brand-foreground"><Smartphone size={30} /></div>
        <h1 className="text-2xl font-bold">Sellio Confirm</h1>
        <p className="mt-1 text-sm text-muted-foreground">{tx('Connectez-vous pour confirmer les commandes.')}</p>
      </div>
      <form onSubmit={submit} className="space-y-3">
        <label className="block">
          <span className="mb-1 block text-sm font-medium">{tx('Numéro de téléphone')}</span>
          <input type="tel" inputMode="tel" autoComplete="tel" required value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="06 12 34 56 78" dir="ltr"
            className="h-14 w-full rounded-xl border border-border bg-card px-4 text-lg outline-none focus:border-brand focus:ring-2 focus:ring-brand/20" />
        </label>
        <label className="block">
          <span className="mb-1 block text-sm font-medium">{tx('Mot de passe')}</span>
          <input type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)}
            className="h-14 w-full rounded-xl border border-border bg-card px-4 text-lg outline-none focus:border-brand focus:ring-2 focus:ring-brand/20" />
        </label>
        {error && <p role="alert" className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</p>}
        <button type="submit" disabled={busy} className="flex h-14 w-full items-center justify-center gap-2 rounded-xl bg-brand text-lg font-semibold text-brand-foreground disabled:opacity-60">
          {busy && <Loader2 size={20} className="animate-spin" />}{tx('Se connecter')}
        </button>
      </form>
      <p className="mt-6 text-center text-sm text-muted-foreground">{tx('Mot de passe oublié ? Demandez un nouveau lien au marchand.')}</p>
      <div className="mt-6 border-t border-border pt-6">
        <p className="mb-2 text-center text-sm text-muted-foreground">{tx('Vous êtes le marchand ? Confirmez vous-même vos commandes ici, avec ou sans confirmatrices.')}</p>
        <button type="button" onClick={() => { rememberConfirmApp(); window.location.href = '/login' }}
          className="flex h-14 w-full items-center justify-center rounded-xl border border-border bg-card text-base font-semibold">{tx('Connexion avec mon compte Sellio')}</button>
      </div>
    </main>
  )
}
