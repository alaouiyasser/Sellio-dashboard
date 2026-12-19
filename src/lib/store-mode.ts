// Which store pages a merchant sees. Pure, no runtime imports (tested by tests/store-mode.test.mjs).
//
// Rule (modular billing):
//   essentiel — the open plan is Essentiel (setup or active, also grace / blocked) and no switch to a Site plan is
//               requested: the merchant sells on his own YouCan / Shopify / WooCommerce. The Sellio store pages
//               (Ma boutique builder, Codes promo, Avis clients, Stock) are hidden from the menu and redirect to
//               /ma-boutique, which shows the connected store instead.
//   sellio    — everything else, exactly as before: a Site plan (pourcentage or forfait), an Essentiel merchant
//               who asked for a Site plan (he prepares his store), no plan yet, legacy billing (flag off).
//   null      — billing state not known yet (loading or API down): callers keep today's behaviour.
import type { BillingState } from './billing'

export type StoreMode = 'essentiel' | 'sellio'

/** The connected-store page of Essentiel merchants. */
export const CONNECTED_STORE_PATH = '/ma-boutique'
/** Pages that only serve the Sellio store (store builder and what lives on its products). */
export const SELLIO_STORE_PATHS = ['/store', '/coupons', '/avis', '/stock'] as const
/** Last known mode, so the menu does not flash the Boutique pages while the billing state loads. */
export const STORE_MODE_HINT_KEY = 'sellio_store_mode'

export function storeModeOf(state: BillingState | null | undefined): StoreMode | null {
  if (!state) return null
  if (state.model !== 'modular') return 'sellio'
  const sub = state.subscription
  const plan = sub?.plan ?? state.banner?.subscription?.plan ?? null
  if (plan !== 'essentiel') return 'sellio'
  const pending = sub?.pending_plan ?? state.banner?.pendingPlanChange?.plan ?? null
  return pending === 'site_pct' || pending === 'site_flat' ? 'sellio' : 'essentiel'
}

const under = (path: string, base: string) => path === base || path.startsWith(base + '/')

export function isSellioStorePath(path: string | null | undefined): boolean {
  const p = String(path ?? '').split(/[?#]/)[0]!
  return SELLIO_STORE_PATHS.some((b) => under(p, b))
}

/** Where an Essentiel merchant goes instead of a Sellio-store page; null = stay. Only for a KNOWN mode. */
export function storeRedirect(path: string | null | undefined, mode: StoreMode | null): string | null {
  return mode === 'essentiel' && isSellioStorePath(path) ? CONNECTED_STORE_PATH : null
}

/** Menu entry shown in this mode (unknown mode → today's menu). */
export function visibleInNav(href: string, mode: StoreMode | null): boolean {
  if (mode === 'essentiel') return !isSellioStorePath(href)
  return href !== CONNECTED_STORE_PATH
}

/** « Voir ma boutique » links. */
export const storeHref = (mode: StoreMode | null) => (mode === 'essentiel' ? CONNECTED_STORE_PATH : '/store')

/** Known mode first, else the hint saved by an earlier visit, else today's behaviour. */
export function effectiveMode(known: StoreMode | null, hint: string | null | undefined): StoreMode {
  return known ?? (hint === 'essentiel' ? 'essentiel' : 'sellio')
}
