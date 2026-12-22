'use client'

// « Accueil » of the phone app (the merchant only): the 4 figures of the Tableau de bord for today / 7 / 30 days,
// what waits on him now (each line opens the right tab), and his balances. Read with his own session, like the
// dashboard (Supabase rows of his shop only).
import { useEffect, useMemo, useState } from 'react'
import { ChevronRight, Loader2, Package, CheckCircle2, Truck, Wallet, Bot, Zap } from 'lucide-react'
import { createClient } from '@/lib/supabase'
import { sessionUser } from '@/lib/session-user'
import { tx, intlLocale } from '@/lib/i18n'
import { ordersInPeriod, presetPeriod, type PresetKey } from '@/lib/period'
import { kpisOf, todoCounts, TODO, TODO_ORDER, TODO_STATUSES, type DashOrder, type TodoKey } from '@/lib/dashboard-view'
import { useBilling } from '@/components/billing/useBilling'
import type { NavKey, OrderChip } from '@/lib/confirm'

const PERIODS: { key: PresetKey; label: string }[] = [{ key: 'today', label: 'Aujourd’hui' }, { key: '7d', label: '7 jours' }, { key: '30d', label: '30 jours' }]
/** Where each « À faire » line goes in the app. */
const TODO_GO: Record<TodoKey, { nav: NavKey; chip?: OrderChip }> = {
  toCall: { nav: 'confirm' }, changes: { nav: 'orders', chip: 'all' }, toShip: { nav: 'orders', chip: 'confirmed' },
  toSettle: { nav: 'orders', chip: 'shipping' }, late: { nav: 'delivery' },
}

export function HomeTab({ shop, onGo, problems }: { shop: string; onGo: (nav: NavKey, chip?: OrderChip) => void; problems?: number }) {
  const [period, setPeriod] = useState<PresetKey>('today')
  const [orders, setOrders] = useState<DashOrder[] | null>(null)
  const [open, setOpen] = useState<DashOrder[] | null>(null)
  const { modular } = useBilling()

  useEffect(() => {
    let alive = true
    setOrders(null)
    const supabase = createClient()
    sessionUser(supabase).then(async ({ data: { user } }) => {
      if (!user) return
      const rows = await ordersInPeriod(supabase, user.id, presetPeriod(period), '*').catch(() => [])
      if (alive) setOrders(rows)
    })
    return () => { alive = false }
  }, [period])

  useEffect(() => {
    const supabase = createClient()
    sessionUser(supabase).then(async ({ data: { user } }) => {
      if (!user) return
      const base = 'status, delivery_tracking_code, carrier_code_pending, out_for_delivery_at'
      const read = (cols: string) => supabase.from('orders').select(cols).eq('tenant_id', user.id).neq('source', 'test').in('status', [...TODO_STATUSES]).limit(5000)
      let r = await read(`${base}, archived_at, deleted_at`)
      if (r.error) r = await read(base)
      const rows = (r.data ?? []) as unknown as Array<DashOrder & { archived_at?: string | null; deleted_at?: string | null }>
      setOpen(rows.filter((o) => !o.archived_at && !o.deleted_at))
    })
  }, [])

  const k = useMemo(() => (orders ? kpisOf(orders) : null), [orders])
  const todo = useMemo(() => (open ? todoCounts(open) : null), [open])
  const nf = (n: number) => n.toLocaleString(intlLocale())
  const pf = (n: number | null) => (n == null ? '—' : `${n.toLocaleString(intlLocale(), { maximumFractionDigits: 1 })} %`)
  const lines = todo ? TODO_ORDER.filter((key) => todo[key] > 0 && key !== 'late') : []

  return (
    <div className="space-y-4">
      <div>
        <p className="text-sm text-muted-foreground">{shop}</p>
        <div className="mt-2 flex gap-1 rounded-xl bg-muted p-1" role="tablist">
          {PERIODS.map((p) => (
            <button key={p.key} type="button" role="tab" aria-selected={period === p.key} onClick={() => setPeriod(p.key)}
              className={`h-9 flex-1 rounded-lg text-sm font-semibold ${period === p.key ? 'bg-card shadow-sm' : 'text-muted-foreground'}`}>{tx(p.label)}</button>
          ))}
        </div>
      </div>

      {!k ? <div className="flex justify-center py-10"><Loader2 className="animate-spin text-muted-foreground" /></div> : (
        <div className="grid grid-cols-2 gap-2">
          <Figure icon={<Package size={16} />} label={tx('Commandes')} value={nf(k.total)} hint={tx('{0} confirmées', [nf(k.confirmed)])} />
          <Figure icon={<CheckCircle2 size={16} />} label={tx('Taux de confirmation')} value={pf(k.confirmRate)} hint={tx('{0} annulées', [nf(k.cancelled)])} />
          <Figure icon={<Truck size={16} />} label={tx('Taux de livraison')} value={pf(k.deliveryRate)} hint={tx('{0} livrées · {1} retournées', [nf(k.delivered), nf(k.returned)])} />
          <Figure icon={<Wallet size={16} />} label={tx('Chiffre d’affaires livré')} value={`${nf(Math.round(k.revenue))} ${tx('MAD')}`} strong />
        </div>
      )}

      <section className="rounded-2xl border border-border bg-card">
        <p className="border-b border-border px-4 py-3 font-semibold">{tx('À faire maintenant')}</p>
        {!todo ? <div className="flex justify-center py-6"><Loader2 size={18} className="animate-spin text-muted-foreground" /></div>
          : lines.length === 0 && !problems ? <p className="px-4 py-4 text-sm text-muted-foreground">{tx('Rien ne vous attend. Bon travail !')}</p>
          : <ul className="divide-y divide-border">
              {lines.map((key) => (
                <li key={key}>
                  <button type="button" onClick={() => onGo(TODO_GO[key].nav, TODO_GO[key].chip)} className="flex w-full items-center gap-3 px-4 py-3 text-start">
                    <span className="min-w-8 rounded-full bg-brand/10 px-2 py-0.5 text-center text-sm font-bold text-brand">{todo[key]}</span>
                    <span className="min-w-0 flex-1"><span className="block font-medium">{tx(TODO[key].label)}</span><span className="block truncate text-xs text-muted-foreground">{tx(TODO[key].hint)}</span></span>
                    <ChevronRight size={16} className="shrink-0 text-muted-foreground rtl:rotate-180" />
                  </button>
                </li>
              ))}
              {!!problems && (
                <li>
                  <button type="button" onClick={() => onGo('delivery')} className="flex w-full items-center gap-3 px-4 py-3 text-start">
                    <span className="min-w-8 rounded-full bg-destructive/10 px-2 py-0.5 text-center text-sm font-bold text-destructive">{problems}</span>
                    <span className="min-w-0 flex-1"><span className="block font-medium">{tx('Problèmes de livraison')}</span><span className="block truncate text-xs text-muted-foreground">{tx('Colis à suivre : le livreur n’a pas pu livrer, ou pas de nouvelles')}</span></span>
                    <ChevronRight size={16} className="shrink-0 text-muted-foreground rtl:rotate-180" />
                  </button>
                </li>
              )}
            </ul>}
      </section>

      {modular?.wallets && (
        <section className="grid grid-cols-2 gap-2">
          <Figure icon={<Bot size={16} />} label={tx('Confirmations IA')} value={nf(modular.wallets.aiConfirmationsLeft)} hint={tx('restantes')} />
          <Figure icon={<Zap size={16} />} label={tx('Actions')} value={nf(modular.wallets.actions)} hint={tx('envois au livreur')} />
        </section>
      )}
    </div>
  )
}

function Figure({ icon, label, value, hint, strong }: { icon: React.ReactNode; label: string; value: string; hint?: string; strong?: boolean }) {
  return (
    <div className={`rounded-2xl border p-3 ${strong ? 'border-brand/30 bg-brand/5' : 'border-border bg-card'}`}>
      <p className="flex items-center gap-1.5 text-xs text-muted-foreground">{icon}{label}</p>
      <p className="mt-1 text-xl font-bold" dir="ltr">{value}</p>
      {hint && <p className="mt-0.5 truncate text-xs text-muted-foreground">{hint}</p>}
    </div>
  )
}
