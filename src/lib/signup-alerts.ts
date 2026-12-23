// Founder's new-signup alerts (console /admin): every account waiting for « Activer » (GET /admin/calls, kind
// 'activation'), newest first, the ones not seen yet in this browser, and the few facts the popup shows.
// Pure, no imports (tests/signup-alerts.test.mjs). The full call summary stays on « Liste d'appels ».

export interface SignupLike {
  key: string
  kind: 'activation' | 'quiz'
  requestId: string | null
  signupAt: string | null
  waitingSince: string
  summary: { facts: { label: string; value: string }[] }
}

export const SIGNUPS_SEEN_KEY = 'sellio_admin_signups_seen'

/** Accounts waiting for activation, newest signup first. */
export function pendingSignups<T extends SignupLike>(items: readonly T[]): T[] {
  const at = (i: T) => i.signupAt ?? i.waitingSince
  return items.filter((i) => i.kind === 'activation' && !!i.requestId).sort((a, b) => at(b).localeCompare(at(a)))
}

/** Signups this browser has not shown yet. */
export function unseenSignups<T extends SignupLike>(items: readonly T[], seen: ReadonlySet<string>): T[] {
  return pendingSignups(items).filter((i) => !seen.has(i.key))
}

/** What the popup and the bell show, in this order (labels of the API's call summary). */
export const SIGNUP_FACTS = ['Nom', 'Ville', 'Email', 'Volume', 'Site', 'Commandes reçues par', 'Livraison', 'Instagram / site'] as const

export function signupFacts(i: SignupLike): { label: string; value: string }[] {
  return SIGNUP_FACTS.map((l) => i.summary.facts.find((f) => f.label === l)).filter((f): f is { label: string; value: string } => !!f)
}

/** Seen keys kept in localStorage: only the ones still pending (the list never grows without end). */
export function nextSeen(prev: ReadonlySet<string>, pendingKeys: readonly string[], shown: readonly string[]): string[] {
  const keep = new Set(pendingKeys)
  return [...new Set([...prev, ...shown])].filter((k) => keep.has(k))
}
