// Custom domains of Sellio stores (phase 4): which hosts the proxy (src/proxy.ts) asks the API about, and a small
// cache of the answers. Pure except for `resolveStoreHost`, which fetches GET /store-host?host= on the API
// (sellio/apps/api/src/modules/store-builder/custom-domain.service.ts resolveHost). No imports: node's test runner loads it.
export interface HostAnswer { slug: string; domain: string | null }

const IPV4 = /^\d{1,3}(\.\d{1,3}){3}$/

/**
 * A host that can only be a merchant's own domain: not the dashboard's addresses, not Vercel's, not Sellio's own
 * domains, not localhost or an IP. Those keep their current behaviour without any API call.
 */
export function isCustomDomainHost(host: string, known: { primaryHost: string; oldHost: string; storeRoot: string }): boolean {
  const h = host.trim().toLowerCase().replace(/:\d+$/, '').replace(/\.$/, '')
  const root = known.storeRoot.toLowerCase()
  if (!h || !h.includes('.') || h.includes('[') || IPV4.test(h)) return false
  if (h === known.primaryHost.toLowerCase() || h === known.oldHost.toLowerCase()) return false
  for (const own of [root, 'sellioagency.com', 'vercel.app', 'vercel.sh', 'localhost'])
    if (h === own || h.endsWith(`.${own}`)) return false
  return /^[a-z0-9.-]+$/.test(h)
}

/** The same path on the store's own domain: « /products/x?y=1 » on « boutique.ma ». */
export const domainRedirectUrl = (domain: string, pathname: string, search: string) => `https://${domain}${pathname}${search}`

/** Answers kept per server instance: found for 60 s (as the API's cache), not found for 30 s, last good one if the API fails. */
const POSITIVE_MS = 60_000
const NEGATIVE_MS = 30_000
const cache = new Map<string, { value: HostAnswer | null; until: number }>()

export function _clearHostCache() { cache.clear() }

/**
 * { slug, domain } for a host, null when no store is there, `undefined` when the API cannot be reached and nothing is
 * cached (the caller then falls back: a slug host keeps working, a custom host shows « momentanément indisponible »).
 */
export async function resolveStoreHost(host: string, api: string, fetchFn: typeof fetch = fetch, now = Date.now()): Promise<HostAnswer | null | undefined> {
  const key = host.toLowerCase()
  const hit = cache.get(key)
  if (hit && hit.until > now) return hit.value
  try {
    const res = await fetchFn(`${api}/store-host?host=${encodeURIComponent(key)}`, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(3000) })
    if (res.status === 404) { cache.set(key, { value: null, until: now + NEGATIVE_MS }); return null }
    const data = await res.json().catch(() => null) as { ok?: boolean; slug?: string; domain?: string | null } | null
    if (!res.ok || !data?.ok || typeof data.slug !== 'string') return hit ? hit.value : undefined
    const value = { slug: data.slug, domain: typeof data.domain === 'string' && data.domain ? data.domain : null }
    cache.set(key, { value, until: now + POSITIVE_MS })
    if (cache.size > 2000) cache.delete(cache.keys().next().value!)
    return value
  } catch {
    return hit ? hit.value : undefined
  }
}
