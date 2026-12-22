'use client'

// The bottom tab bar of the phone app (founder, 22 Dec 2026): like a real app, in reach of the thumb, above the
// iPhone's home bar. Each tab can carry a count (orders to call, parcels with a delivery problem).
import { Home, ListOrdered, PhoneCall, Truck, Package, PackageCheck, Menu } from 'lucide-react'
import { tx } from '@/lib/i18n'
import { NAV_LABEL, type NavKey } from '@/lib/confirm'

const ICON: Record<NavKey, typeof Home> = {
  home: Home, orders: ListOrdered, confirm: PhoneCall, delivery: Truck, pack: Package, returns: PackageCheck, more: Menu,
}

export default function BottomNav({ items, current, counts, onPick }: {
  items: NavKey[]; current: NavKey; counts: Partial<Record<NavKey, number>>; onPick: (k: NavKey) => void
}) {
  return (
    <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-background/95 backdrop-blur" style={{ paddingBottom: 'env(safe-area-inset-bottom)' }} aria-label={tx('Navigation')}>
      <ul className="mx-auto flex max-w-lg">
        {items.map((k) => {
          const Icon = ICON[k]
          const on = current === k
          const n = counts[k]
          return (
            <li key={k} className="flex-1">
              <button type="button" onClick={() => onPick(k)} aria-current={on ? 'page' : undefined}
                className={`relative flex h-16 w-full flex-col items-center justify-center gap-1 text-[11px] font-semibold ${on ? 'text-brand' : 'text-muted-foreground'}`}>
                <span className="relative">
                  <Icon size={22} strokeWidth={on ? 2.4 : 2} />
                  {!!n && <span className="absolute -end-3 -top-1.5 min-w-[18px] rounded-full bg-destructive px-1 text-center text-[10px] font-bold leading-[18px] text-white">{n > 99 ? '99+' : n}</span>}
                </span>
                {tx(NAV_LABEL[k])}
              </button>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}
