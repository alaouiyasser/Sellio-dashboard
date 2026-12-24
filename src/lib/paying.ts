// « Payant » in the founder console: what the API answers and the words shown for it. Rules live in the API
// (sellio/apps/api/src/modules/sellio-ads/merchant-paying.ts). Pure, no imports: tested in tests/paying.test.mjs.

/** waiting: leaves when the merchant opens his dashboard; claimed: leaving now; unsure: fired but not seen. */
export type PayingStatus = 'waiting' | 'claimed' | 'sent' | 'unsure'
export interface PayingState {
  ready: boolean
  paying: boolean
  record: { amountDh: number; source: string; markedAt: string; status: PayingStatus; sentAt: string | null; lastError: string | null; lastErrorAt: string | null } | null
  payment: { source: 'transfer' | 'recharge' | 'plan'; id: string; amountDh: number; at: string } | null
  test: { undoable: boolean } | null
  founder: boolean
}

/** After « Valider » / « Activer »: ask « Payant ? » only for a real payment of a merchant never decided on. */
export const shouldAsk = (s: PayingState): boolean => s.ready && !!s.payment && !s.record && !s.test && !s.founder

/** « 1 189,50 » → 1189.5. Same rule as the API: 1 to 100 000 DH, two decimals at most. null = refused. */
export function parseAmount(v: string): number | null {
  const t = v.trim().replace(/[\s\u00a0\u202f]/g, '').replace(',', '.')
  if (!/^\d+(\.\d{1,2})?$/.test(t)) return null
  const n = Number(t)
  return n >= 1 && n <= 100_000 ? n : null
}

export const PAYMENT_LABEL: Record<string, string> = { transfer: 'virement validé', recharge: 'recharge validée', plan: 'paiement de la formule', manual: 'montant saisi' }

export interface StatusText { label: string; tone: 'success' | 'warning' | 'destructive' | 'muted'; help: string; retry: boolean }
/** The Purchase as the founder reads it. */
export function statusText(r: NonNullable<PayingState['record']>, paying: boolean): StatusText {
  if (r.status === 'sent') return { label: 'Envoyé à Meta', tone: 'success', retry: false, help: 'Le Purchase est parti une fois. Il ne repartira jamais, même après d’autres paiements.' }
  if (!paying) return { label: 'Pas envoyé', tone: 'muted', retry: false, help: 'Ce marchand n’est plus « Payant » : rien ne part chez Meta.' }
  if (r.status === 'unsure') return { label: 'À vérifier', tone: 'destructive', retry: true, help: 'Son navigateur a lancé le Purchase mais n’a pas pu confirmer le départ. Regardez dans Meta Events Manager : s’il n’y est pas, « Réessayer ».' }
  if (r.status === 'claimed') return { label: 'Envoi en cours', tone: 'warning', retry: false, help: 'Son navigateur l’envoie en ce moment.' }
  if (r.lastError === 'blocked') return { label: 'Bloqué chez lui', tone: 'warning', retry: false, help: 'Un bloqueur de publicité a empêché le pixel de charger. Il sera réessayé à sa prochaine visite, ou depuis un autre appareil.' }
  return { label: 'En attente', tone: 'warning', retry: false, help: 'Le Purchase partira tout seul la prochaine fois que ce marchand ouvrira son dashboard.' }
}
