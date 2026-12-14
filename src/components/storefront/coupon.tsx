'use client'
// The buyer's promo code on the public store: typed in the order form or brought by a ?code= link, kept for this tab
// (sessionStorage, per store) so the cart drawer and the product page's form use the same code. The API checks it
// on every quote and again on the order: nothing here decides a price.
import { createContext, useCallback, useContext, useEffect, useMemo, useSyncExternalStore, type ReactNode } from 'react'
import { codeFromSearch, couponStorageKey, normalizeCode } from '@/lib/coupons'

const EVENT = 'sellio-coupon'

function read(slug: string): string | null {
  try { return normalizeCode(sessionStorage.getItem(couponStorageKey(slug))) } catch { return null }
}
function write(slug: string, code: string | null) {
  try {
    if (code) sessionStorage.setItem(couponStorageKey(slug), code)
    else sessionStorage.removeItem(couponStorageKey(slug))
  } catch { /* private mode: the code lives until the page changes */ }
  window.dispatchEvent(new Event(EVENT))
}
function subscribe(cb: () => void) {
  window.addEventListener(EVENT, cb)
  window.addEventListener('storage', cb)
  return () => { window.removeEventListener(EVENT, cb); window.removeEventListener('storage', cb) }
}

interface CouponCtx {
  /** The store has a code that can be used now (GET /s/<slug> → couponsEnabled). */
  enabled: boolean
  /** The code the buyer applied (normalized), or null. */
  code: string | null
  apply: (code: string | null) => void
}
const Ctx = createContext<CouponCtx>({ enabled: false, code: null, apply: () => {} })

export function CouponProvider({ slug, enabled, preview, children }: { slug: string; enabled: boolean; preview: boolean; children: ReactNode }) {
  const code = useSyncExternalStore(subscribe, () => (preview ? null : read(slug)), () => null)
  // ?code=XYZ (link shared by the merchant): applied once, on the store's own pages (never in the merchant's preview).
  useEffect(() => {
    if (preview) return
    const fromLink = codeFromSearch(window.location.search)
    if (fromLink && fromLink !== read(slug)) write(slug, fromLink)
  }, [slug, preview])
  const apply = useCallback((c: string | null) => write(slug, c ? normalizeCode(c) : null), [slug])
  const value = useMemo(() => ({ enabled: enabled && !preview, code, apply }), [enabled, preview, code, apply])
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export const useCoupon = () => useContext(Ctx)
