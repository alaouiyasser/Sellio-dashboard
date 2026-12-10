// Pure (no runtime import): tested by tests/carrier-banner.test.mjs.
import type { CreditsBalance } from './credits-api'

/**
 * « Connect a delivery company » banner, or null. Every plan. A Démarrage account that is not
 * activated yet keeps its activation banner (activation comes first).
 */
export function carrierBanner(b: CreditsBalance | null | undefined): { held: number } | null {
  if (!b || b.carrierConnected !== false) return null
  if (b.plan === 'demarrage' && b.activated === false) return null
  return { held: Math.max(0, Number(b.heldOrders) || 0) }
}
