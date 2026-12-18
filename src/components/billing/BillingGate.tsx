'use client'
// What wraps every dashboard page (technical spec « Dashboard »): with the legacy billing, today's capacity
// banner; with the modular billing, the plan picker while there is no plan, the block screen while the
// subscription is blocked (Billing stays reachable), else the billing banner above the page.
import { usePathname } from 'next/navigation'
import CapacityBanner from '@/components/credits/CapacityBanner'
import PageHeader from '@/components/layout/PageHeader'
import { tx } from '@/lib/i18n'
import { useBilling } from './useBilling'
import BillingBanner from './BillingBanner'
import PlanPicker from './PlanPicker'
import SubscriptionBlock from './SubscriptionBlock'

const ALWAYS_OPEN = ['/billing']

export default function BillingGate({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  const { state, modular, prices, reload } = useBilling(pathname)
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
