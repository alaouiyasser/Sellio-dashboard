'use client'
// The billing state and public prices for any component (shell, banner, buttons, pages). Refreshed on each
// page change through billingApi's short cache; null while loading or when the API cannot be reached.
import { useCallback, useEffect, useState } from 'react'
import { billingApi } from '@/lib/billing-api'
import type { BillingState, Prices } from '@/lib/billing'

export function useBilling(key?: unknown) {
  const [state, setState] = useState<BillingState | null>(null)
  const [prices, setPrices] = useState<Prices | null>(null)
  const [tick, setTick] = useState(0)
  const reload = useCallback(() => setTick((n) => n + 1), [])
  useEffect(() => {
    let alive = true
    billingApi.state(tick > 0).then((s) => { if (alive) setState(s) }).catch(() => { if (alive) setState(null) })
    billingApi.prices().then((p) => { if (alive) setPrices(p) }).catch(() => {})
    return () => { alive = false }
  }, [key, tick])
  const modular = state?.model === 'modular' ? state : null
  return { state, modular, prices, reload }
}
