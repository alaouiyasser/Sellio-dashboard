// Custom domain of a Sellio store (phase 4): what the API returns (sellio/apps/api/src/modules/store-builder/
// custom-domain.service.ts DomainView) and the small rules the panel uses (components/store/DomainPanel.tsx).
// The same panel serves the merchant (storeApi.domain) and the founder's assisted setup (adminApi.storeDomain).

export type DomainState = 'pending' | 'active'

export interface DnsRecord {
  type: 'A' | 'CNAME' | 'TXT'
  /** As typed at the registrar: « @ », « www », « _vercel »… */
  name: string
  value: string
  host: string
  purpose: 'site' | 'www' | 'verify'
  /** true: Vercel sees it right; false: not yet; null: not known. */
  ok: boolean | null
}

export interface DomainView {
  available: boolean
  domain: string | null
  alt: string | null
  state: DomainState | null
  records: DnsRecord[]
  addedAt: string | null
  checkedAt: string | null
  activeAt: string | null
  storeAddress: string
}

export interface DomainApi {
  get: () => Promise<DomainView>
  connect: (domain: string) => Promise<DomainView>
  check: () => Promise<DomainView>
  remove: () => Promise<DomainView>
}

/** While a domain waits: the panel asks again every 30 s, for 20 min at most (the worker goes on every 10 min). */
export const POLL_MS = 30_000
export const POLL_FOR_MS = 20 * 60_000

/** What the merchant typed, cleaned as the API does (« https://www.Boutique.ma/fr » → « www.boutique.ma »). */
export const cleanDomainInput = (v: string) =>
  v.trim().toLowerCase().replace(/^[a-z][a-z0-9+.-]*:\/\//, '').replace(/[/?#].*$/, '').replace(/:\d+$/, '').replace(/\.$/, '')

/** A plausible domain before asking the API (the API has the final word). */
export const looksLikeDomain = (v: string) => /^(?!-)[a-z0-9-]{1,63}(\.(?!-)[a-z0-9-]{1,63})+$/.test(cleanDomainInput(v))

/** Which records are done, for the « 2 sur 3 » line. */
export const recordsDone = (records: DnsRecord[]) => ({ done: records.filter((r) => r.ok === true).length, total: records.length })
