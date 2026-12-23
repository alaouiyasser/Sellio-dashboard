// Carrier account problems: the API's shape and the pure rules the order page uses (no i18n here: node tests import it).

export type CarrierProblemCode = 'key_refused' | 'ameex_no_sender' | 'sendit_pickup_city' | 'elite_store_missing' | 'sandbox_key'

export interface CarrierProblem {
  code: CarrierProblemCode | string
  /** blocked: the carrier refuses the account right now (Sellio tests it again before each send). warning: sending still possible. */
  level: 'blocked' | 'warning'
  /** The carrier's own words, for its support. */
  detail: string
  since: string | null
}

/** The carrier named in « Erreur envoi <carrier>: … » (the last failed hand-over), or ''. Pure. */
export function failedCarrier(deliveryStatus: string | null | undefined, prefix: string): string {
  const m = new RegExp(`^${prefix}\\s+([a-z0-9_-]+):`, 'i').exec(String(deliveryStatus ?? ''))
  return m ? m[1]!.toLowerCase() : ''
}

/**
 * Which carrier to preselect for « Envoyer » : the default (else the first), unless the carrier refuses the account
 * right now and another one has no known problem. A warning never moves the merchant's choice. Pure.
 */
export function pickCarrier<T extends { provider: string; isDefault: boolean; problem?: CarrierProblem }>(list: T[]): string {
  const first = list.find((c) => c.isDefault) ?? list[0]
  if (!first) return ''
  if (first.problem?.level !== 'blocked') return first.provider
  return (list.find((c) => !c.problem) ?? first).provider
}
