// Founder admin of the modular billing: labels, the settings form and the checks the API and SQL make
// (billing_setting_set, parseOffer, adjustWallet, subscription_activate), so a mistake is shown before the
// request. Pure, no imports: tested in tests/admin-billing.test.mjs.

export type WalletKind = 'site_commission' | 'ai_confirmation' | 'actions'
export type Plan = 'essentiel' | 'site_pct' | 'site_flat'

type TenantRef = { name: string | null; company_name: string | null } | null
export interface QueueRecharge {
  id: string; tenant_id: string; kind: WalletKind; amount_dh: number | string; units: number | null
  transfer_ref: string | null; requested_at: string; tenants: TenantRef
  /** Other declarations (any merchant: recharges not rejected, plan payments) with the same transfer reference. */
  duplicateOf?: DuplicateRef[]
}
/** A declaration that reuses a transfer reference: a wallet recharge, a plan payment waiting, or one already validated. */
export interface DuplicateRef { id: string; tenantId: string; source?: 'recharge' | 'plan' | 'plan_paid' | 'transfer'; what?: string; status: string; amountDh: number | null; requestedAt: string | null }
/** « recharge Actions déjà créditée, 50,00 DH » — what the other declaration of the same transfer was for. */
export function duplicateText(d: DuplicateRef, mad: (n: number, dh?: boolean) => string): string {
  const what = d.source === 'transfer' ? 'panier (un virement, plusieurs lignes)'
    : d.source === 'plan' || d.source === 'plan_paid'
    ? `paiement de la formule ${PLAN_LABEL[d.what as Plan] ?? d.what ?? ''}`.trim()
    : `recharge ${WALLET_LABEL[d.what as WalletKind] ?? ''}`.trim()
  const state = d.source === 'plan_paid' || d.status === 'validated' ? 'déjà validé(e)' : 'en attente'
  return `${what} ${state}${d.amountDh != null ? `, ${mad(d.amountDh, true)}` : ''}`
}
export interface QueueSubscription {
  id: string; tenant_id: string; plan: Plan; status: 'pending_activation' | 'pending_payment' | 'active' | 'canceled'
  period_start: string | null; period_end: string | null; price_dh: number | string; pending_plan: Plan | null
  pending_from: string | null; payment_ref: string | null; created_at: string; tenants: TenantRef
  duplicateOf?: DuplicateRef[]
}
/** A cart: one bank transfer declared once, paying several wallets and/or months of the plan. */
export interface QueueTransfer {
  id: string; tenant_id: string; transfer_ref: string; total_dh: number | string; plan: Plan | null; plan_months: number | null
  plan_amount_dh: number | string | null; requested_at: string; tenants: TenantRef
  // Confirmatrice places (20 Dec 2026): created or extended when the transfer is validated.
  team_new_seats?: number | null; team_renew_seats?: string[] | null; team_months?: number | null; team_amount_dh?: number | string | null
  lines: Array<{ id: string; kind: WalletKind; amount_dh: number | string; units: number | null; status: string }>
  duplicateOf?: DuplicateRef[]
}
/** The cart's lines as the founder reads them, in the order of the wallets, the plan, then the places: « Actions : 50,00 DH (250 actions) ». */
export function transferLines(t: Pick<QueueTransfer, 'lines' | 'plan' | 'plan_months' | 'plan_amount_dh' | 'team_new_seats' | 'team_renew_seats' | 'team_months' | 'team_amount_dh'>, mad: (n: number, dh?: boolean) => string,
  int: (n: number) => string = (n) => String(n)): string[] {
  const order: WalletKind[] = ['ai_confirmation', 'actions', 'site_commission']
  const out = [...t.lines].sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind)).map((l) =>
    `${WALLET_LABEL[l.kind] ?? l.kind} : ${mad(Number(l.amount_dh), true)}${l.kind === 'actions' && l.units != null ? ` (${int(l.units)} actions)` : ''}`)
  if (t.plan && t.plan_months) out.push(`Formule ${PLAN_LABEL[t.plan] ?? t.plan} : ${t.plan_months} mois, ${mad(Number(t.plan_amount_dh ?? 0), true)}`)
  if (t.team_months) {
    const fresh = Number(t.team_new_seats ?? 0), renew = (t.team_renew_seats ?? []).length
    const what = [fresh ? `${fresh} nouvelle(s)` : '', renew ? `${renew} renouvelée(s)` : ''].filter(Boolean).join(' + ')
    out.push(`Places utilisateurs : ${what}, ${t.team_months} mois, ${mad(Number(t.team_amount_dh ?? 0), true)}`)
  }
  return out
}
export interface BillingQueue { recharges: QueueRecharge[]; subscriptions: QueueSubscription[]; upgrades: QueueSubscription[]; transfers?: QueueTransfer[] }
export interface SettingRow { key: string; value: unknown; updated_at: string | null; updated_by: string | null }
export interface SettingHistory { id: number; key: string; old_value: unknown; new_value: unknown; changed_by: string | null; changed_at: string }
export interface WelcomeOffer {
  id: string; name: string; actions: number; ai_confirmation_dh: number | string; site_welcome_orders: number
  free_months_essentiel: number; active: boolean; created_at?: string; grants?: number
}
export interface OfferGrant { id: number; offer_id: string; granted_at: string; granted_by: string | null; months_applied_at: string | null; welcome_offers: { name: string } | null }
export interface TenantBilling {
  wallets: { site_commission: number; ai_confirmation: number; actions: number; aiConfirmationsLeft?: number }
  state: string
  subscription: QueueSubscription | null
  grants: OfferGrant[]
  ledger: { id: number; kind: WalletKind; amount: number | string; balance_after: number | string; reason: string; order_id: string | null; meta: Record<string, unknown> | null; created_at: string }[]
}
export interface RevenueStreams {
  subscriptions: number; commission: number; ai: number; actions: number; legacy: number; total: number
  cashIn: number; walletRecharges: number; actionsUsed: number
}
export interface BillingOverview extends RevenueStreams { from: string; to: string; byTenant: Record<string, RevenueStreams> }

export const tenantName = (t: { tenants?: TenantRef; tenant_id: string }) => t.tenants?.company_name || t.tenants?.name || t.tenant_id.slice(0, 8)
export const PLAN_LABEL: Record<Plan, string> = { essentiel: 'Essentiel', site_pct: 'Site au pourcentage', site_flat: 'Site forfait' }
export const WALLET_LABEL: Record<WalletKind, string> = { ai_confirmation: 'Confirmation IA', actions: 'Actions', site_commission: 'Commission boutique' }
export const WALLET_KINDS: readonly WalletKind[] = ['ai_confirmation', 'actions', 'site_commission']
export const STATE_LABEL: Record<string, string> = { none: 'Sans formule', setup: 'En attente d’activation', active: 'Active', grace: 'Délai de grâce', blocked: 'Bloquée' }
export const STREAM_LABEL: Record<'subscriptions' | 'commission' | 'ai' | 'actions' | 'legacy', string> = {
  subscriptions: 'Abonnements', commission: 'Commission boutique', ai: 'Confirmation IA', actions: 'Actions', legacy: 'Ancienne facturation (5 DH)',
}

const n = (v: unknown) => { const x = Number(v); return Number.isFinite(x) ? x : 0 }
const twoDecimals = (x: number) => Math.abs(x * 100 - Math.round(x * 100)) < 1e-6

// ─── Queue ───────────────────────────────────────────────────────────────────────────────────────

/** What the row waits for: a first activation, a declared plan payment (renewal) or nothing. */
export function subscriptionTask(s: QueueSubscription): 'activate' | 'payment' | null {
  if (s.status === 'pending_activation' || s.status === 'pending_payment') return 'activate'
  if (s.status === 'active' && s.payment_ref) return 'payment'
  return null
}
/** Months prefilled in the queue: none for Site au pourcentage (no end date), else 1. */
export const defaultMonths = (plan: Plan) => (plan === 'site_pct' ? 0 : 1)
/** Same rule as subscription_activate: 0 to 24 whole months; at least 1 for a paid plan unless free months apply. */
export function monthsError(plan: Plan, months: number, freeMonths = 0): string | null {
  if (!Number.isInteger(months) || months < 0 || months > 24) return 'Nombre de mois invalide (0 à 24).'
  if (plan !== 'site_pct' && months + freeMonths < 1) return 'Au moins 1 mois pour cette formule.'
  return null
}
/** Amount the founder should have received for the months validated. */
export const amountDue = (s: Pick<QueueSubscription, 'plan' | 'price_dh'>, months: number) => (s.plan === 'site_pct' ? 0 : Math.round(n(s.price_dh) * months * 100) / 100)

// ─── Wallet correction ───────────────────────────────────────────────────────────────────────────

/** Same checks as adjustWallet: non-zero, whole actions or 2 decimals in DH, a reason. */
export function adjustError(kind: WalletKind, amount: number, note: string): string | null {
  if (!WALLET_KINDS.includes(kind)) return 'Choisissez un solde.'
  if (!Number.isFinite(amount) || amount === 0 || Math.abs(amount) > 100_000) return 'Montant invalide.'
  if (kind === 'actions' ? !Number.isInteger(amount) : !twoDecimals(amount)) return kind === 'actions' ? 'Les actions sont un nombre entier.' : 'Deux décimales au plus.'
  if (!note.trim()) return 'Indiquez la raison de la correction.'
  return null
}

// ─── Welcome offers ──────────────────────────────────────────────────────────────────────────────

export interface OfferForm { name: string; actions: string; ai_confirmation_dh: string; site_welcome_orders: string; free_months_essentiel: string }
export const emptyOffer: OfferForm = { name: '', actions: '0', ai_confirmation_dh: '0', site_welcome_orders: '0', free_months_essentiel: '0' }
export const offerToForm = (o: WelcomeOffer): OfferForm => ({
  name: o.name, actions: String(o.actions), ai_confirmation_dh: String(n(o.ai_confirmation_dh)),
  site_welcome_orders: String(o.site_welcome_orders), free_months_essentiel: String(o.free_months_essentiel),
})
/** Same checks as the API's parseOffer: the body to send, or the first problem. */
export function offerBody(f: OfferForm): { body: Omit<WelcomeOffer, 'id' | 'active' | 'created_at' | 'grants'> } | { error: string } {
  const name = f.name.trim()
  if (name.length < 2 || name.length > 80) return { error: 'Nom : 2 à 80 caractères.' }
  const int = (raw: string, max: number, field: string): number | string => {
    const x = raw.trim() === '' ? 0 : Number(raw.trim().replace(',', '.'))
    return Number.isInteger(x) && x >= 0 && x <= max ? x : `${field} : nombre entier de 0 à ${max}.`
  }
  const actions = int(f.actions, 100_000, 'Actions')
  if (typeof actions === 'string') return { error: actions }
  const dh = f.ai_confirmation_dh.trim() === '' ? 0 : Number(f.ai_confirmation_dh.trim().replace(',', '.'))
  if (!Number.isFinite(dh) || dh < 0 || dh > 100_000 || !twoDecimals(dh)) return { error: 'Solde IA : montant en DH, deux décimales au plus.' }
  const site = int(f.site_welcome_orders, 10_000, 'Commandes site offertes')
  if (typeof site === 'string') return { error: site }
  const months = int(f.free_months_essentiel, 24, 'Mois Essentiel offerts')
  if (typeof months === 'string') return { error: months }
  return { body: { name, actions, ai_confirmation_dh: dh, site_welcome_orders: site, free_months_essentiel: months } }
}
/** « 250 actions · 21,00 DH IA · 10 commandes site · 1 mois Essentiel », or « Rien ». */
export function offerSummary(o: Pick<WelcomeOffer, 'actions' | 'ai_confirmation_dh' | 'site_welcome_orders' | 'free_months_essentiel'>): string {
  const parts: string[] = []
  if (o.actions > 0) parts.push(`${o.actions} actions`)
  if (n(o.ai_confirmation_dh) > 0) parts.push(`${n(o.ai_confirmation_dh).toFixed(2).replace('.', ',')} DH IA`)
  if (o.site_welcome_orders > 0) parts.push(`${o.site_welcome_orders} commande(s) site sans commission`)
  if (o.free_months_essentiel > 0) parts.push(`${o.free_months_essentiel} mois Essentiel`)
  return parts.length ? parts.join(' · ') : 'Rien'
}

// ─── Settings (billing_setting_set) ──────────────────────────────────────────────────────────────

type Field = { name: string; label: string }
export interface SettingMeta {
  key: string; label: string; help: string
  type: 'bool' | 'dh' | 'dh0' | 'rate' | 'int' | 'floor' | 'object'
  fields?: Field[]
}
/** Every key billing_setting_set accepts, in the order of the page. */
export const SETTINGS: SettingMeta[] = [
  { key: 'plan_prices_dh', label: 'Prix des abonnements (DH / mois)', type: 'object', help: 'Essentiel et Site forfait. Un changement vaut pour les mois validés ensuite.',
    fields: [{ name: 'essentiel', label: 'Essentiel' }, { name: 'site_flat', label: 'Site forfait' }] },
  { key: 'site_commission_rate', label: 'Commission Site au pourcentage', type: 'rate', help: 'En %, sur les produits de chaque commande de la boutique Sellio, prise à son arrivée (0,5 = 0,5 %).' },
  { key: 'ai_confirmation_price_dh', label: 'Prix d’une confirmation IA (DH)', type: 'dh', help: 'Pris sur le solde IA pour chaque commande confirmée par l’IA (lien de suivi et numéro du livreur compris).' },
  { key: 'action_price_dh', label: 'Prix d’une action (DH)', type: 'dh', help: 'Une recharge achète montant ÷ prix actions entières.' },
  { key: 'actions_per_carrier_push', label: 'Actions par envoi au transporteur', type: 'int', help: 'La seule chose qui consomme des actions. La lecture des commandes par l’IA est gratuite.' },
  { key: 'actions_min_recharge_dh', label: 'Recharge minimum : actions (DH)', type: 'dh', help: 'Montant minimum d’un virement pour les actions.' },
  { key: 'ai_confirmation_min_recharge_dh', label: 'Recharge minimum : confirmation IA (DH)', type: 'dh', help: 'Montant minimum d’un virement pour le solde IA.' },
  { key: 'site_commission_min_recharge_dh', label: 'Recharge minimum : commission (DH)', type: 'dh', help: 'Montant minimum d’un virement pour le solde commission.' },
  { key: 'site_commission_floor_dh', label: 'Solde commission minimum (DH)', type: 'floor', help: 'Entre −100 et 0 : en dessous, les commandes du site attendent une recharge.' },
  { key: 'subscription_grace_days', label: 'Jours de grâce', type: 'int', help: 'Jours après la fin de l’abonnement avant le blocage.' },
  { key: 'wallet_low_thresholds', label: 'Alertes de solde bas', type: 'object', help: 'Le marchand est prévenu sous ces seuils.',
    fields: [{ name: 'actions', label: 'Actions' }, { name: 'ai_confirmation_count', label: 'Confirmations IA' }, { name: 'site_commission_dh', label: 'Commission (DH)' }] },
  { key: 'ai_max_replies', label: 'Réponses IA max par commande', type: 'int', help: 'Nombre de réponses de l’IA dans une conversation de confirmation.' },
  { key: 'ai_max_reminders', label: 'Relances IA max par commande', type: 'int', help: 'Relances envoyées si le client ne répond pas.' },
  { key: 'team_free_seats', label: 'Utilisateurs gratuits par marchand', type: 'int', help: 'Nombre d’utilisateurs sans frais (Sellio Team), quel que soit leur rôle. Change aussi le site et le dashboard. Un marchand peut avoir son propre réglage (page du marchand).' },
  { key: 'team_seat_price_dh', label: 'Prix d’un utilisateur en plus (DH / mois)', type: 'dh0', help: 'Prix d’une place par mois, payée dans Facturation avec les autres options (jamais prise sur un solde). 0 = gratuit. Change aussi le site et le dashboard.' },
  { key: 'modular_enabled', label: 'Facturation modulaire active', type: 'bool', help: 'Bascule de toute la facturation. Retapez « modular_enabled » pour confirmer.' },
]
export const settingMeta = (key: string) => SETTINGS.find((s) => s.key === key) ?? null

/** Stored value → form text (the rate shown in %, numbers with a comma-free dot). */
export function settingToForm(meta: SettingMeta, value: unknown): Record<string, string> {
  if (meta.type === 'object') {
    const o = (value && typeof value === 'object' ? value : {}) as Record<string, unknown>
    return Object.fromEntries((meta.fields ?? []).map((f) => [f.name, o[f.name] === undefined ? '' : String(o[f.name])]))
  }
  if (meta.type === 'bool') return { value: value === true ? 'true' : 'false' }
  if (meta.type === 'rate') return { value: value === undefined || value === null ? '' : String(Math.round(n(value) * 100 * 10_000) / 10_000) }
  return { value: value === undefined || value === null ? '' : String(value) }
}

/** Form text → the JSON value billing_setting_set accepts, or the problem. Same checks as the SQL. */
export function settingFromForm(meta: SettingMeta, form: Record<string, string>): { value: unknown } | { error: string } {
  const num = (raw: string | undefined) => { const t = (raw ?? '').trim().replace(',', '.'); return t === '' ? NaN : Number(t) }
  if (meta.type === 'bool') return form.value === 'true' || form.value === 'false' ? { value: form.value === 'true' } : { error: 'Oui ou non.' }
  if (meta.type === 'object') {
    const out: Record<string, number> = {}
    for (const f of meta.fields ?? []) {
      const x = num(form[f.name])
      if (!Number.isFinite(x)) return { error: `${f.label} : nombre requis.` }
      if (meta.key === 'plan_prices_dh' ? !(x > 0) || !twoDecimals(x) : x < 0) return { error: meta.key === 'plan_prices_dh' ? `${f.label} : prix positif, deux décimales au plus.` : `${f.label} : nombre positif ou 0.` }
      out[f.name] = x
    }
    return { value: out }
  }
  const x = num(form.value)
  if (!Number.isFinite(x)) return { error: 'Nombre requis.' }
  if (meta.type === 'rate') {
    if (!(x > 0 && x < 100)) return { error: 'Entre 0 et 100 % (exclus).' }
    return { value: Math.round(x * 10_000) / 1_000_000 }
  }
  if (meta.type === 'dh') return x > 0 && twoDecimals(x) ? { value: x } : { error: 'Montant positif, deux décimales au plus.' }
  if (meta.type === 'dh0') return x >= 0 && x <= 10000 && twoDecimals(x) ? { value: x } : { error: 'Montant entre 0 et 10 000, deux décimales au plus.' }
  if (meta.type === 'floor') return x >= -100 && x <= 0 && twoDecimals(x) ? { value: x } : { error: 'Entre −100 et 0.' }
  if (meta.key === 'team_free_seats' && x > 50) return { error: '50 au plus.' }
  return Number.isInteger(x) && x >= 0 ? { value: x } : { error: 'Nombre entier positif ou 0.' }
}

/** A stored value as one line (history and read-only rows). */
export function settingText(meta: SettingMeta | null, value: unknown): string {
  if (value === null || value === undefined) return '—'
  if (!meta) return JSON.stringify(value)
  if (meta.type === 'bool') return value === true ? 'Oui' : 'Non'
  if (meta.type === 'rate') return `${String(Math.round(n(value) * 100 * 10_000) / 10_000).replace('.', ',')} %`
  if (meta.type === 'object') {
    const o = (value && typeof value === 'object' ? value : {}) as Record<string, unknown>
    return (meta.fields ?? []).map((f) => `${f.label} ${o[f.name] ?? '—'}`).join(' · ')
  }
  return String(value).replace('.', ',')
}

// ─── Revenue ─────────────────────────────────────────────────────────────────────────────────────

/** Morocco days for the last `days` days, today included (overview?from=&to=). */
export function rangeFor(days: number, now = new Date()): { from: string; to: string } {
  const day = (d: Date) => d.toLocaleDateString('en-CA', { timeZone: 'Africa/Casablanca' })
  const to = day(now)
  const from = day(new Date(Date.parse(`${to}T12:00:00Z`) - (Math.max(1, Math.min(366, days)) - 1) * 86_400_000))
  return { from, to }
}
