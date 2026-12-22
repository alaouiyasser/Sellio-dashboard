'use client'

// « Commandes » of the phone app (the merchant only): search by name, phone or reference, filter by group, newest
// first, 30 at a time. A tap opens the order on the phone's order screen (call, WhatsApp, decide, edit, ship).
import { useEffect, useState } from 'react'
import { Loader2, MapPin, Search, X } from 'lucide-react'
import { createClient } from '@/lib/supabase'
import { sessionUser } from '@/lib/session-user'
import { tx } from '@/lib/i18n'
import { STATUS_GROUPS, customerName, orderCity, productsLine, statusLabel } from '@/lib/order-view'
import { ORDER_CHIPS, money, searchTerm, since, type OrderChip } from '@/lib/confirm'
import { ProductThumb } from '@/components/ui/ProductThumb'
import { useOrderImages } from '@/lib/use-order-images'

const PAGE = 30
const COLS = 'id, external_id, status, customer_name, customer_phone, shipping_address, items, total_price, currency, created_at, source'

export function OrdersTab({ chip, onChip, onOpen }: { chip: OrderChip; onChip: (c: OrderChip) => void; onOpen: (id: string) => void }) {
  const [q, setQ] = useState('')
  const [term, setTerm] = useState('')
  const [limit, setLimit] = useState(PAGE)
  const [rows, setRows] = useState<any[] | null>(null)   // eslint-disable-line @typescript-eslint/no-explicit-any
  const [more, setMore] = useState(false)
  const images = useOrderImages((rows ?? []).map((o) => String(o.id)))

  useEffect(() => { const id = setTimeout(() => { setTerm(searchTerm(q)); setLimit(PAGE) }, 300); return () => clearTimeout(id) }, [q])

  useEffect(() => {
    let alive = true
    const supabase = createClient()
    sessionUser(supabase).then(async ({ data: { user } }) => {
      if (!user) return
      const read = (withDeleted: boolean) => {
        let x = supabase.from('orders').select(withDeleted ? `${COLS}, deleted_at` : COLS).eq('tenant_id', user.id).neq('source', 'test')
        if (withDeleted) x = x.is('deleted_at', null)
        if (chip !== 'all') x = x.in('status', STATUS_GROUPS[chip] ?? [])
        if (term) x = x.or(`customer_name.ilike.%${term}%,customer_phone.ilike.%${term}%,external_id.ilike.%${term}%`)
        return x.order('created_at', { ascending: false }).range(0, limit)
      }
      let r = await read(true)
      if (r.error) r = await read(false)
      if (!alive) return
      const data = (r.data ?? []) as unknown[]
      setMore(data.length > limit)
      setRows(data.slice(0, limit))
    })
    return () => { alive = false }
  }, [chip, term, limit])

  return (
    <div className="space-y-3">
      <div className="relative">
        <Search size={18} className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
        <input value={q} onChange={(e) => setQ(e.target.value)} inputMode="search" placeholder={tx('Nom, téléphone ou référence')}
          className="h-12 w-full rounded-xl border border-border bg-card ps-10 pe-10 text-base" />
        {q && <button type="button" onClick={() => setQ('')} aria-label={tx('Effacer')} className="absolute end-2 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full text-muted-foreground"><X size={16} /></button>}
      </div>
      <div className="-mx-4 flex gap-1.5 overflow-x-auto px-4 [scrollbar-width:none]">
        {ORDER_CHIPS.map((c) => (
          <button key={c.key} type="button" onClick={() => { onChip(c.key); setLimit(PAGE) }}
            className={`h-9 shrink-0 rounded-full px-3.5 text-sm font-semibold ${chip === c.key ? 'bg-foreground text-background' : 'border border-border bg-card text-muted-foreground'}`}>{tx(c.label)}</button>
        ))}
      </div>
      {!rows ? <div className="flex justify-center py-12"><Loader2 className="animate-spin text-muted-foreground" /></div>
        : rows.length === 0 ? <p className="py-12 text-center text-sm text-muted-foreground">{term ? tx('Aucune commande ne correspond.') : tx('Aucune commande ici pour le moment.')}</p>
        : <>
            <ul className="space-y-2">
              {rows.map((o) => {
                const st = statusLabel(o.status)
                return (
                  <li key={o.id}>
                    <button type="button" onClick={() => onOpen(o.id)} className="w-full rounded-2xl border border-border bg-card p-3 text-start transition active:scale-[0.99]">
                      <div className="flex items-start justify-between gap-2">
                        <ProductThumb src={images[o.id]?.image} size="sm" />
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-semibold">{customerName(o) || tx('Client sans nom')}</p>
                          <p className="mt-0.5 flex items-center gap-1 truncate text-xs text-muted-foreground"><MapPin size={12} className="shrink-0" />{orderCity(o) || '—'} · {tx('il y a {0}', [since(o.created_at)])}</p>
                        </div>
                        <p className="shrink-0 font-bold" dir="ltr">{money(Number(o.total_price ?? 0), o.currency ?? 'MAD')}</p>
                      </div>
                      <div className="mt-2 flex items-center justify-between gap-2">
                        <p className="min-w-0 truncate text-sm text-muted-foreground">{productsLine(o)}</p>
                        <span className="shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold" style={{ background: st.bg, color: st.color }}>{st.label}</span>
                      </div>
                    </button>
                  </li>
                )
              })}
            </ul>
            {more && <button type="button" onClick={() => setLimit((n) => n + PAGE)} className="h-12 w-full rounded-xl border border-border bg-card text-sm font-semibold">{tx('Voir plus')}</button>}
          </>}
    </div>
  )
}
