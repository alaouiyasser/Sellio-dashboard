'use client'
// What wraps every dashboard page (technical spec « Dashboard »): with the legacy billing, today's capacity
// banner; with the modular billing, the plan picker while there is no plan, the block screen while the
// subscription is blocked (Billing stays reachable), else the billing banner above the page.
// Essentiel merchants (lib/store-mode.ts) never see the Sellio store pages: those paths go to /ma-boutique.
import { useEffect } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import { Loader2 } from 'lucide-react'
import { storeRedirect } from '@/lib/store-mode'
import CapacityBanner from '@/components/credits/CapacityBanner'
import PageHeader from '@/components/layout/PageHeader'
import { tx } from '@/lib/i18n'
import { useBilling } from './useBilling'
import BillingBanner from './BillingBanner'
import PlanPicker from './PlanPicker'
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
  if (!open && modular && modular.state === 'none' && prices) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
        <PageHeader title={tx('Choisissez votre formule')} subtitle={tx('Sellio s’active dès que l’équipe a validé votre choix.')} />
        <div style={{ flex: 1, overflow: 'auto', padding: 24 }}>
          <PlanPicker prices={prices} current={null} signupHasSite={modular.signupHasSite} onDone={reload} />
        </div>
      </div>
    )
  }
  if (!open && modular && modular.state === 'blocked') return <SubscriptionBlock banner={modular.banner} prices={prices} priceDh={modular.subscription?.price_dh} onDone={reload} />
  return <>{modular && <BillingBanner banner={modular.banner} />}{children}</>
}
