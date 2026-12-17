// Stock sync with Shopify and YouCan on the Boutiques page (modular billing): which state the store is in and
// what the nightly check found. Pure, no imports: tested in tests/stock-sync.test.mjs.

export type StockProvider = 'shopify' | 'youcan'
export interface StockAlert { id: number; provider: StockProvider; external_variant_id: string; platform_actual: number | null; run_date: string }

/**
 * on: Sellio sends its stock changes. reconnect: the store must approve the stock access again (the API lists
 * it in the banner's reconnectApps). hidden: nothing to show (YouCan until its stock calls are verified, or an
 * unknown state).
 */
export function stockSyncState(provider: StockProvider, stockSync: boolean | null | undefined, reconnectApps: readonly string[] | undefined): 'on' | 'reconnect' | 'hidden' {
  if (stockSync === true) return 'on'
  if ((reconnectApps ?? []).includes(provider)) return 'reconnect'
  return 'hidden'
}

/** French text of one alert (for tx): negative stock on the platform, or an update still not sent. */
export function alertText(a: Pick<StockAlert, 'platform_actual'>): { msg: string; vars: (string | number)[] } {
  return typeof a.platform_actual === 'number' && a.platform_actual < 0
    ? { msg: 'Stock négatif : {0}', vars: [a.platform_actual] }
    : { msg: 'Mise à jour du stock en retard', vars: [] }
}

/** Alerts of the latest nightly check only (older runs are history), at most `max`. */
export function latestAlerts(rows: StockAlert[], max = 20): StockAlert[] {
  const last = rows.reduce((d, r) => (r.run_date > d ? r.run_date : d), '')
  return rows.filter((r) => r.run_date === last).slice(0, max)
}
