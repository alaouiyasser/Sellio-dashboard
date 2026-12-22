'use client'
// Plus → Notifications: which events ring on this phone. Only the events this user can act on are listed (her
// permissions); everything is on until she switches something off.
import { useEffect, useState } from 'react'
import { Bell, Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import { tx } from '@/lib/i18n'
import { confirmApi } from '@/lib/confirm-api'
import { confirmPushEndpoint } from '@/lib/confirm-push'
import { TEAM_PUSH_LABEL, kindsToSave, type TeamPushKind } from '@/lib/confirm'

export function NotifySettings() {
  const [endpoint, setEndpoint] = useState<string | null>(null)
  const [offered, setOffered] = useState<TeamPushKind[] | null>(null)
  const [on, setOn] = useState<TeamPushKind[]>([])
  const [busy, setBusy] = useState<TeamPushKind | null>(null)

  useEffect(() => {
    let alive = true
    confirmPushEndpoint().then(async (ep) => {
      if (!ep || !alive) return
      setEndpoint(ep)
      try {
        const r = await confirmApi.pushKinds(ep)
        if (!alive) return
        setOffered(r.offered)
        setOn(r.kinds ? r.offered.filter((k) => r.kinds!.includes(k)) : r.offered)
      } catch { if (alive) setOffered([]) }
    })
    return () => { alive = false }
  }, [])

  async function toggle(k: TeamPushKind) {
    if (!endpoint || !offered || busy) return
    const next = on.includes(k) ? on.filter((x) => x !== k) : [...on, k]
    setBusy(k)
    setOn(next)
    try {
      const r = await confirmApi.savePushKinds(endpoint, kindsToSave(next, offered))
      if (!r.saved) { setOn(on); toast.error(tx('Ce réglage arrive bientôt. Toutes les notifications restent activées.')) }
    } catch { setOn(on); toast.error(tx('Pas de connexion. Réessayez.')) }
    finally { setBusy(null) }
  }

  if (!endpoint) return null
  return (
    <section className="rounded-2xl border border-border bg-card p-4">
      <p className="flex items-center gap-2 font-semibold"><Bell size={18} className="text-brand" />{tx('Notifications sur ce téléphone')}</p>
      {!offered ? <div className="flex justify-center py-4"><Loader2 size={18} className="animate-spin text-muted-foreground" /></div>
        : <ul className="mt-3 space-y-1">
            {offered.map((k) => (
              <li key={k}>
                <label className="flex min-h-14 cursor-pointer items-center justify-between gap-3 rounded-xl px-1 py-2">
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold">{tx(TEAM_PUSH_LABEL[k].title)}</span>
                    <span className="block text-xs text-muted-foreground">{tx(TEAM_PUSH_LABEL[k].hint)}</span>
                  </span>
                  <input type="checkbox" role="switch" checked={on.includes(k)} disabled={busy === k} onChange={() => toggle(k)}
                    className="h-6 w-11 shrink-0 cursor-pointer appearance-none rounded-full bg-muted transition before:block before:h-5 before:w-5 before:translate-x-0.5 before:rounded-full before:bg-white before:shadow before:transition checked:bg-brand checked:before:translate-x-5 rtl:checked:before:-translate-x-5" />
                </label>
              </li>
            ))}
          </ul>}
    </section>
  )
}
