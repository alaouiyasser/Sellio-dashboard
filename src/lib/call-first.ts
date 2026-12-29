// Call-first access (founder's rule, Dec 2026): where the waiting screen goes, its call times and its WhatsApp
// link. Pure, no imports (tests/call-first.test.mjs). API: sellio/apps/api/src/modules/onboarding/access.ts.

export type CallMoment = 'matin' | 'apres_midi' | 'soir'

/** French source strings (keys of messages/ui/*.json): the button label and the time in a sentence. */
export const CALL_MOMENTS: ReadonlyArray<{ id: CallMoment; label: string; when: string }> = [
  { id: 'matin', label: 'Le matin', when: 'le matin' },
  { id: 'apres_midi', label: 'L’après-midi', when: 'l’après-midi' },
  { id: 'soir', label: 'Le soir', when: 'le soir' },
]

interface GateLike { needsActivation?: boolean; needsPhone: boolean; needsEmail: boolean; needsCarrier: boolean }

/**
 * Where the waiting screen sends the merchant, or null to stay. The phone and email come first (the founder
 * calls that number); once activated, straight into the dashboard (founder, 26 Dec 2026): the delivery company is
 * the first step of « Démarrer avec Sellio » there, never a page in front of it.
 */
/**
 * The profile step (/completer-profil) only asks the WhatsApp number of an account that waits for the founder's call
 * (he calls that number). Founder's rule (28 Dec 2026): after login nothing is asked, an activated merchant goes
 * straight into his dashboard; the email is never asked (optional in Paramètres), whatever an older API says.
 */
export const needsProfile = (g: GateLike): boolean => !!g.needsActivation && g.needsPhone

export function nextAfterGate(g: GateLike): string | null {
  if (needsProfile(g)) return '/completer-profil'
  if (g.needsActivation) return null
  return '/dashboard'
}

/** wa.me link to Sellio's support number (digits from the API), or null when none is set. */
export function waitingWhatsappLink(support: string | null | undefined, text: string): string | null {
  const n = String(support ?? '').replace(/\D/g, '')
  return n.length >= 8 && n.length <= 15 ? `https://wa.me/${n}?text=${encodeURIComponent(text)}` : null
}

/**
 * Server-side gate (dashboard proxy, 23 Dec 2026): a Démarrage account the founder has not activated yet gets no
 * dashboard page at all, only these (the waiting screen, the profile step, the quiz, login / auth, the founder
 * console whose API checks the founder itself, the public stores). Same rule as the API (onboarding/access.ts).
 */
export const OPEN_WHILE_WAITING = ['/en-attente', '/completer-profil', '/demarrer', '/login', '/auth', '/admin', '/storefront', '/confirm'] as const

export function openWhileWaiting(path: string): boolean {
  return OPEN_WHILE_WAITING.some((p) => path === p || path.startsWith(`${p}/`))
}

/** True while the account must wait for the founder's call. Unknown plan / no row → never locked (no lock-out on a read error). */
export function waitsForActivation(t: { plan?: string | null; activated_at?: string | null } | null | undefined): boolean {
  return !!t && t.plan === 'demarrage' && !t.activated_at
}
