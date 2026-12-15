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
 * calls that number); once activated, Livraison opens to connect the delivery company during the call.
 */
export function nextAfterGate(g: GateLike): string | null {
  if (g.needsPhone || g.needsEmail) return '/completer-profil'
  if (g.needsActivation) return null
  return g.needsCarrier ? '/configuration/livraison' : '/livraison'
}

/** wa.me link to Sellio's support number (digits from the API), or null when none is set. */
export function waitingWhatsappLink(support: string | null | undefined, text: string): string | null {
  const n = String(support ?? '').replace(/\D/g, '')
  return n.length >= 8 && n.length <= 15 ? `https://wa.me/${n}?text=${encodeURIComponent(text)}` : null
}
