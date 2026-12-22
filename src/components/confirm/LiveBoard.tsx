'use client'
// Tableau live for the merchant (founder, 22 Dec 2026: « tableau ah ikon fih shkon khdam db live o kolshi »):
// who has the app open now and who is on a call, each person's day, the queue, and the orders waiting over an hour
// with no call yet. Read again every 20 seconds while it is on screen. Shown in Sellio Team (Accueil) and in Équipe.
import { useCallback, useEffect, useState } from 'react'
import { AlertTriangle, Loader2, PhoneCall, Radio } from 'lucide-react'
import { tx } from '@/lib/i18n'
import { confirmApi } from '@/lib/confirm-api'
import { REFRESH_MS, durationLabel, since, type LiveData } from '@/lib/confirm'

export default function LiveBoard({ onOpen, compact }: { onOpen?: (orderId: string) => void; compact?: boolean }) {
  const [d, setD] = useState<LiveData | null>(null)
  const [failed, setFailed] = useState(false)
  const load = useCallback(async () => {
    try { setD(await confirmApi.live()); setFailed(false) } catch { setFailed(true) }
  }, [])
  useEffect(() => {
    void load()
    const id = setInterval(() => { if (document.visibilityState === 'visible') void load() }, REFRESH_MS)
    return () => clearInterval(id)
  }, [load])

  if (!d) return failed ? null : <div className="flex justify-center py-6"><Loader2 className="animate-spin text-muted-foreground" /></div>
  const online = d.users.filter((u) => u.online)
  return (
    <section className="rounded-2xl border border-border bg-card p-4">
      <div className="flex items-center justify-between gap-2">
        <p className="flex items-center gap-2 font-semibold"><Radio size={18} className="text-success" />{tx('En direct')}</p>
        <span className="text-xs text-muted-foreground">{tx('{0} en ligne', [online.length])}</span>
      </div>

      <div className="mt-3 grid grid-cols-3 gap-2 text-center">
        <Tile value={d.queue.todo} label={tx('À appeler')} />
        <Tile value={d.queue.ai} label={tx('Chez l’agent IA')} />
        <Tile value={d.queue.late} label={tx('+1 h sans appel')} tone={d.queue.late ? 'text-destructive' : undefined} />
      </div>

      {d.queue.late > 0 && (
        <div className="mt-3 rounded-xl border border-destructive/30 bg-destructive/5 p-3 text-sm">
          <p className="flex items-center gap-1.5 font-semibold"><AlertTriangle size={15} className="text-destructive" />
            {tx('{0} commande(s) attendent depuis plus d’une heure sans appel', [d.queue.late])}</p>
          {!compact && (
            <ul className="mt-2 space-y-1">
              {d.queue.lateList.map((o) => (
                <li key={o.id} className="flex items-center justify-between gap-2">
                  {onOpen
                    ? <button type="button" onClick={() => onOpen(o.id)} className="min-w-0 truncate text-start font-medium underline">{o.name || tx('Client sans nom')}</button>
                    : <span className="min-w-0 truncate font-medium">{o.name || tx('Client sans nom')}</span>}
                  <span className="shrink-0 text-xs text-muted-foreground">{o.city ? `${o.city} · ` : ''}{durationLabel(o.waitedMin)}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      <ul className="mt-3 divide-y divide-border">
        {d.users.length === 0 && <li className="py-3 text-sm text-muted-foreground">{tx('Personne n’a encore ouvert l’app aujourd’hui.')}</li>}
        {d.users.map((u) => (
          <li key={u.key} className="flex items-center justify-between gap-3 py-2.5">
            <div className="min-w-0">
              <p className="flex items-center gap-2 truncate font-semibold">
                <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${u.online ? 'bg-success' : 'bg-muted-foreground/40'}`} aria-hidden="true" />
                {u.name}
              </p>
              <p className="truncate text-xs text-muted-foreground">
                {u.calling ? <span className="inline-flex items-center gap-1 font-medium text-brand"><PhoneCall size={12} />{tx('Appelle {0}', [u.calling.name || tx('Client sans nom')])}</span>
                  : u.online ? tx('En ligne') : u.lastSeen ? tx('Vu il y a {0}', [since(u.lastSeen)]) : tx('Pas encore connecté aujourd’hui')}
                {u.minutesToday > 0 ? ` · ${tx('{0} dans l’app', [durationLabel(u.minutesToday)])}` : ''}
              </p>
            </div>
            <div className="shrink-0 text-end text-xs">
              <p><b className="text-sm">{u.today.calls}</b> {tx('appels')}</p>
              <p className="text-muted-foreground">{u.today.confirmed} {tx('confirmées')}{u.today.confirmRate != null ? ` · ${u.today.confirmRate} %` : ''}</p>
            </div>
          </li>
        ))}
      </ul>
    </section>
  )
}

function Tile({ value, label, tone }: { value: number; label: string; tone?: string }) {
  return (
    <div className="rounded-xl bg-muted p-2">
      <p className={`text-xl font-bold ${tone ?? ''}`}>{value}</p>
      <p className="text-[11px] leading-tight text-muted-foreground">{label}</p>
    </div>
  )
}
