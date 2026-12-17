'use client'
// The cost in actions of a paid button, shown before the click (« 1 action », « 12 actions »). Renders nothing
// with the legacy billing. `enough` lets the caller disable the button and offer « Recharger ».
import { costTag } from '@/lib/billing'
import { tx } from '@/lib/i18n'
import { useBilling } from './useBilling'

export function useCostTag(pushes = 1) {
  const { modular, prices } = useBilling()
  if (!modular || !prices) return null
  return costTag(pushes, prices.actionCosts.carrier_push, modular.wallets.actions)
}

export default function CostTag({ pushes = 1 }: { pushes?: number }) {
  const c = useCostTag(pushes)
  if (!c || c.units === 0) return null
  return (
    <span style={{ fontSize: 11, fontWeight: 600, padding: '1px 6px', borderRadius: 'var(--radius-pill)', marginInlineStart: 6,
      background: c.enough ? 'var(--separator)' : 'color-mix(in srgb, var(--destructive) 15%, transparent)',
      color: c.enough ? 'var(--text-muted)' : 'var(--destructive)' }}>
      {c.units === 1 ? tx('1 action') : tx('{0} actions', [c.units])}
    </span>
  )
}
