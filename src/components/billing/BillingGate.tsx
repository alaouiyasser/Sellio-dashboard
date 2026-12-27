'use client'
// What wraps every dashboard page (technical spec « Dashboard »): with the legacy billing, today's capacity
// banner; with the modular billing, a « Choisissez votre formule » bar while there is no plan, the block screen while the
// subscription is blocked (Billing stays reachable), else the billing banner above the page.
// Essentiel merchants (lib/store-mode.ts) never see the Sellio store pages: those paths go to /ma-boutique.
import { useEffect } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import Link from 'next/link'
import { Loader2 } from 'lucide-react'
import { storeRedirect } from '@/lib/store-mode'
import CapacityBanner from '@/components/credits/CapacityBanner'
import { tx } from '@/lib/i18n'
import { useBilling } from './useBilling'
import BillingBanner from './BillingBanner'
import SubscriptionBlock from './SubscriptionBlock'
import { useStoreMode } from './useStoreMode'

const ALWAYS_OPEN = ['/billing']

export default function BillingGate({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  const router = useRouter()
  const { state, modular, prices, reload } = useBilling(pathname)
  const { mode, known } = useStoreMode(state)
  // Only a KNOWN mode redirects: while loading, or when the API is down, the page shows as before.
  const redirect = known ? storeRedirect(pathname, mode) : null
  useEffect(() => { if (redirect) router.replace(redirect) }, [redirect, router])
  if (redirect) {
    return (
      <div role="status" aria-live="polite" style={{ display: 'grid', placeItems: 'center', padding: 48, color: 'var(--text-muted)' }}>
        <Loader2 size={20} strokeWidth={1.8} className="animate-spin" aria-label={tx('Chargement…')} />
      </div>
    )
  }
  if (!state || state.model === 'legacy') return <><CapacityBanner />{children}</>
  const open = ALWAYS_OPEN.some((p) => pathname === p || pathname.startsWith(p + '/'))
  // No plan yet (the founder activated the account and let the merchant choose it): the dashboard opens anyway
  // (founder, 26 Dec 2026), with this bar on top and « Choisissez votre formule » as the first step of « Démarrer ».
  // Only an activated account gets here (the proxy keeps the others on /en-attente).
  if (!open && modular && modular.state === 'none') {
    return (
      <>
        <div role="status" style={{
          display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap', padding: '10px 16px', margin: '12px 16px 0', borderRadius: 12,
          border: '1px solid color-mix(in srgb, var(--warning) 40%, var(--border))', background: 'color-mix(in srgb, var(--warning) 8%, var(--card))',
        }}>
          <span style={{ flex: 1, minWidth: 220, fontSize: 13, color: 'var(--text)' }}>
            {tx('Choisissez votre formule : vos commandes attendent, sans message au client, tant qu’aucune formule n’est active.')}
          </span>
          <Link href="/billing" style={{ fontSize: 13, fontWeight: 700, color: 'var(--brand)', textDecoration: 'none', whiteSpace: 'nowrap' }}>{tx('Choisir ma formule')}</Link>
        </div>
        {children}
      </>
    )
  }
  if (!open && modular && modular.state === 'blocked') return <SubscriptionBlock banner={modular.banner} prices={prices} priceDh={modular.subscription?.price_dh} onDone={reload} />
  return <>{modular && <BillingBanner banner={modular.banner} activated={!!modular.accountActivated} />}{children}</>
}
