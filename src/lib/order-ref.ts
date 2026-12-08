// The short order number shown to the merchant (Orders list, banners, detail page, activity page).
// DISPLAY ONLY: links and lookups keep the raw orders.id / external_id.
// Same rule as the API (Sellio apps/api/src/utils/order-ref.ts), same test table (tests/order-ref.test.mjs).
//
//   store-<uuid>  (Sellio store)      → first 8 hex of the UUID, uppercase   store-3d3eeb68-…  → 3D3EEB68
//   <uuid>        (YouCan)            → first 8 hex, uppercase               9b9b88aa-fb76-…   → 9B9B88AA
//   anything else (Shopify, Woo, …)   → unchanged                            6123456789012, 15, TEST-1783…
//   no external_id                    → first 8 chars of orders.id, uppercase
// Strict: a full 8-4-4-4-12 hex UUID only; near-misses stay unchanged. Running it on its own output changes nothing.

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const STORE_PREFIX = 'store-'

export function displayOrderRef(externalId: unknown, id?: unknown): string {
  const raw = externalId === null || externalId === undefined ? '' : String(externalId).trim()
  if (raw) {
    if (UUID.test(raw)) return raw.slice(0, 8).toUpperCase()
    if (raw.startsWith(STORE_PREFIX) && UUID.test(raw.slice(STORE_PREFIX.length))) {
      return raw.slice(STORE_PREFIX.length, STORE_PREFIX.length + 8).toUpperCase()
    }
    return raw
  }
  const fallback = id === null || id === undefined ? '' : String(id).trim()
  return fallback ? fallback.slice(0, 8).toUpperCase() : ''
}

/** Search: the raw reference or the short number, case-insensitive. `q` must already be lower-case. */
export function orderRefMatches(o: { external_id?: string | null; id?: string | null }, q: string): boolean {
  if (!q) return false
  return String(o.external_id ?? o.id ?? '').toLowerCase().includes(q)
    || displayOrderRef(o.external_id, o.id).toLowerCase().includes(q)
}
