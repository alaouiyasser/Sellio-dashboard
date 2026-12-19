'use client'
// Store mode (lib/store-mode.ts) from a billing state the caller already has, plus the hint saved by an earlier
// visit so the menu does not flash the Boutique pages for an Essentiel merchant while the state loads.
// `known` is false until the API answered: redirects wait for it, the menu uses the hint meanwhile.
import { useEffect, useSyncExternalStore } from 'react'
import type { BillingState } from '@/lib/billing'
import { STORE_MODE_HINT_KEY, effectiveMode, storeModeOf, type StoreMode } from '@/lib/store-mode'

const subscribe = (cb: () => void) => {
  window.addEventListener('storage', cb)
  return () => window.removeEventListener('storage', cb)
}
const readHint = () => { try { return localStorage.getItem(STORE_MODE_HINT_KEY) } catch { return null } }

export function useStoreMode(state: BillingState | null | undefined): { mode: StoreMode; known: boolean } {
  const hint = useSyncExternalStore(subscribe, readHint, () => null)
  const known = storeModeOf(state)
  useEffect(() => {
    if (!known) return
    try { if (localStorage.getItem(STORE_MODE_HINT_KEY) !== known) localStorage.setItem(STORE_MODE_HINT_KEY, known) } catch { /* private mode */ }
  }, [known])
  return { mode: effectiveMode(known, hint), known: known !== null }
}
