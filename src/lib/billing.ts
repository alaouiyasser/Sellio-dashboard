// Modular billing in the dashboard (technical spec « Dashboard »): the shapes of GET /api/billing/state and
// /api/billing/prices, and the pure rules the pages share. No imports: tested with `node --test`
// (tests/billing.test.mjs). Texts are French keys for tx(); every price comes from /billing/prices.

export type WalletKind = 'site_commission' | 'ai_confirmation' | 'actions'
export type Plan = 'essentiel' | 'site_pct' | 'site_flat'
export type PlanState = 'none' | 'setup' | 'active' | 'grace' | 'blocked'
export type BannerReason =
  | 'plan_required' | 'plan_pending_activation' | 'subscription_expiring' | 'subscription_grace' | 'subscription_blocked'
  | 'site_commission' | 'ai_balance' | 'push_blocked' | 'reconnect_app'
export type AiMode = 'off' | 'all' | 'night' | 'percentage' | 'source'
export type ManualAction = 'confirm' | 'cancel' | 'unreachable' | 'postpone'

export interface Wallets { site_commission: number; ai_confirmation: number; actions: number; aiConfirmationsLeft: number }
export interface Subscription {
  id: string; plan: Plan; status: string; period_start: string | null; period_end: string | null
  price_dh: number | string | null; payment_ref?: string | null; pending_plan?: Plan | null; pending_from?: string | null
}
export interface Banner {
  reasons: BannerReason[]; heldSiteOrders: number; aiWaitingOrders: number; pushBlockedOrders: number
  reconnectApps?: Array<'shopify' | 'youcan'>
  subscription: { state: PlanState; plan: Plan | null; periodEnd: string | null; graceEnd: string | null; daysLeft: number | null; paymentDeclared: boolean }
  pendingPlanChange: { plan: Plan; from: string | null } | null
}
export type BillingState =
  /** wallets: flag off again after the launch while a balance is not 0 (shown read only). */
  | { model: 'legacy'; wallets?: Wallets }
  | { model: 'modular'; wallets: Wallets; state: PlanState; subscription: Subscription | null; banner: Banner; signupHasSite: boolean | null; siteWelcomeLeft: number }
export interface Prices {
  plans: { essentiel: number; site_flat: number; site_pct_rate: number }
  siteCommissionRate: number
  aiConfirmationPriceDh: number
  actionPriceDh: number
  minRecharge: { site_commission: number; ai_confirmation: number; actions: number }
  actionCosts: { carrier_push: number }
  graceDays: number
}
export interface LedgerRow { id: number; kind: WalletKind; amount: number | string; balance_after: number | string; reason: string; order_id: string | null; created_at: string; meta?: Record<string, unknown> | null }

export const WALLET_KINDS: readonly WalletKind[] = ['ai_confirmation', 'actions', 'site_commission']
const num = (v: unknown) => { const n = Number(v); return Number.isFinite(n) ? n : 0 }

// ─── Money ───────────────────────────────────────────────────────────────────────────────────────

/** « 35,70 DH » / « 35.70 DH » / « 35٫70 د.م. »-free: digits by locale, always two decimals, DH after. */
export function fmtDh(amount: unknown, locale = 'fr-MA'): string {
  const s = new Intl.NumberFormat(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(num(amount))
  return `${s} DH`
}
/** Whole actions bought by `amount` DH at `price` DH each, in cents so 50 / 0.2 is exactly 250. */
export function actionsFor(amount: unknown, price: unknown): number {
  const a = Math.round(num(amount) * 100), p = Math.round(num(price) * 100)
  return a > 0 && p > 0 ? Math.floor(a / p) : 0
}
/** AI confirmations a balance still covers (the API's aiConfirmationsLeft does the same). */
export function confirmationsLeft(balance: unknown, price: unknown): number {
  const b = Math.round(num(balance) * 100), p = Math.round(num(price) * 100)
  return b > 0 && p > 0 ? Math.floor(b / p) : 0
}

// ─── Sellio's bank accounts (RIB) ──────────────────────────────────────────────────────────────────

export interface BankAccount { bank: string; holder: string; rib: string }
/** The RIB's digits only (spaces, dots and dashes typed by the founder are dropped). */
export const ribDigits = (s: unknown) => (typeof s === 'string' ? s.replace(/[\s.-]/g, '') : '')
/** « 000 000 0000000000000000 00 »: bank, city, account, key, as Moroccan banks print it. */
export function fmtRib(rib: string): string {
  const d = ribDigits(rib)
  return d.length === 24 ? `${d.slice(0, 3)} ${d.slice(3, 6)} ${d.slice(6, 22)} ${d.slice(22)}` : d
}
/** French message (for tx) and its values for the founder's form, or null when the accounts can be saved. */
export function bankAccountsError(list: BankAccount[]): { msg: string; vars?: (string | number)[] } | null {
  if (list.length > 2) return { msg: 'Deux comptes au plus.' }
  for (const [i, a] of list.entries()) {
    if (!a.bank.trim() || a.bank.trim().length > 60) return { msg: 'Compte {0} : nom de la banque requis.', vars: [i + 1] }
    if (!a.holder.trim() || a.holder.trim().length > 80) return { msg: 'Compte {0} : titulaire requis.', vars: [i + 1] }
    if (!/^[0-9]{24}$/.test(ribDigits(a.rib))) return { msg: 'Compte {0} : le RIB doit avoir 24 chiffres.', vars: [i + 1] }
  }
  return null
}

// ─── Recharge ────────────────────────────────────────────────────────────────────────────────────

export interface RechargeInput { kind: WalletKind; amount: number; transferRef: string }
/** French message (for tx) and its values, or null when the request can be sent. */
export function rechargeError(i: RechargeInput, prices: Prices | null): { msg: string; vars?: (string | number)[] } | null {
  if (!WALLET_KINDS.includes(i.kind)) return { msg: 'Choisissez un solde' }
  if (!Number.isFinite(i.amount) || i.amount <= 0) return { msg: 'Indiquez le montant du virement' }
  if (Math.abs(i.amount * 100 - Math.round(i.amount * 100)) > 1e-6) return { msg: 'Montant invalide (2 décimales au plus)' }
  const min = prices?.minRecharge?.[i.kind]
  if (typeof min === 'number' && i.amount < min) return { msg: 'Recharge minimum : {0} DH', vars: [min] }
  const ref = i.transferRef.trim()
  if (ref.length < 3) return { msg: 'Indiquez la référence du virement' }
  if (ref.length > 100) return { msg: 'Référence trop longue (100 caractères au plus)' }
  return null
}

// ─── Cart: one transfer pays several things ──────────────────────────────────────────────────────

/** A wallet line (amount typed, '' = not in the cart) and the months of the plan (0 = not in the cart). */
export interface CartInput { amounts: Partial<Record<WalletKind, string>>; months: number; planPriceDh: number | null; transferRef: string }
export interface CartLine { kind: WalletKind; amount_dh: number }
const parseAmount = (v: unknown) => Number(String(v ?? '').trim().replace(',', '.'))

/** The wallet lines in the cart, in the order of WALLET_KINDS (amounts typed, not yet checked). */
export function cartLines(c: Pick<CartInput, 'amounts'>): CartLine[] {
  return WALLET_KINDS.filter((k) => c.amounts[k] !== undefined).map((k) => ({ kind: k, amount_dh: parseAmount(c.amounts[k]) }))
}
/** The plan's months as one amount (price × months, rounded to the cent). */
export function cartPlanAmount(c: Pick<CartInput, 'months' | 'planPriceDh'>): number {
  return c.months > 0 && c.planPriceDh ? Math.round(c.planPriceDh * c.months * 100) / 100 : 0
}
/** What the merchant transfers: every line plus the plan, in cents so it adds up exactly. */
export function cartTotal(c: Pick<CartInput, 'amounts' | 'months' | 'planPriceDh'>): number {
  const cents = cartLines(c).reduce((s, l) => s + (Number.isFinite(l.amount_dh) && l.amount_dh > 0 ? Math.round(l.amount_dh * 100) : 0), 0)
  return (cents + Math.round(cartPlanAmount(c) * 100)) / 100
}
/** The cart before the payment step (no reference yet): French message (for tx) and values, or null. */
export function cartItemsError(c: Omit<CartInput, 'transferRef'>, prices: Prices | null): { msg: string; vars?: (string | number)[] } | null {
  const lines = cartLines(c)
  if (!lines.length && c.months <= 0) return { msg: 'Ajoutez au moins un élément au panier' }
  if (!Number.isInteger(c.months) || c.months < 0 || c.months > 12) return { msg: 'Nombre de mois invalide (1 à 12)' }
  if (c.months > 0 && !c.planPriceDh) return { msg: 'Votre formule n’a pas d’abonnement à payer' }
  for (const l of lines) {
    const err = rechargeError({ kind: l.kind, amount: l.amount_dh, transferRef: 'ok-ref' }, prices)
    if (err) return err
  }
  return null
}
export function cartError(c: CartInput, prices: Prices | null): { msg: string; vars?: (string | number)[] } | null {
  const err = cartItemsError(c, prices)
  if (err) return err
  const ref = c.transferRef.trim()
  if (ref.length < 3) return { msg: 'Indiquez la référence du virement' }
  if (ref.length > 100) return { msg: 'Référence trop longue (100 caractères au plus)' }
  return null
}
/** The body of POST /api/billing/transfers. */
export function cartPayload(c: CartInput): { transfer_ref: string; lines: CartLine[]; plan_months: number } {
  return { transfer_ref: c.transferRef.trim(), lines: cartLines(c).map((l) => ({ kind: l.kind, amount_dh: Math.round(l.amount_dh * 100) / 100 })), plan_months: c.months }
}

// ─── Banner ──────────────────────────────────────────────────────────────────────────────────────

export interface BannerLine { reason: BannerReason; text: string; vars: (string | number)[]; href: string; tone: 'danger' | 'warning' | 'info' }
/** One line per reason, most urgent first, as the API orders them. */
export function bannerLines(b: Banner | null | undefined): BannerLine[] {
  if (!b) return []
  const s = b.subscription
  const out: BannerLine[] = []
  for (const r of b.reasons) {
    if (r === 'plan_required') out.push({ reason: r, text: 'Choisissez votre formule pour continuer', vars: [], href: '/billing', tone: 'danger' })
    else if (r === 'plan_pending_activation') out.push({ reason: r, text: 'Formule choisie : en attente d’activation par l’équipe Sellio', vars: [], href: '/billing', tone: 'info' })
    else if (r === 'subscription_expiring') out.push({ reason: r, text: s.daysLeft === 0 ? 'Votre abonnement se termine aujourd’hui' : 'Votre abonnement expire dans {0} jour(s)', vars: s.daysLeft ? [s.daysLeft] : [], href: '/billing?pay=plan', tone: 'warning' })
    else if (r === 'subscription_grace') out.push({ reason: r, text: 'Abonnement expiré : renouvelez avant le {0} pour ne pas être bloqué', vars: [s.graceEnd ?? ''], href: '/billing?pay=plan', tone: 'danger' })
    else if (r === 'subscription_blocked') out.push({ reason: r, text: 'Compte bloqué : renouvelez votre abonnement', vars: [], href: '/billing?pay=plan', tone: 'danger' })
    else if (r === 'site_commission') out.push({ reason: r, text: '{0} commande(s) du site en attente : rechargez la commission', vars: [b.heldSiteOrders], href: '/billing?recharge=site_commission', tone: 'danger' })
    else if (r === 'ai_balance') out.push({ reason: r, text: '{0} commande(s) en attente — solde IA', vars: [b.aiWaitingOrders], href: '/billing?recharge=ai_confirmation', tone: 'warning' })
    else if (r === 'push_blocked') out.push({ reason: r, text: '{0} envoi(s) bloqué(s) : plus d’actions', vars: [b.pushBlockedOrders], href: '/billing?recharge=actions', tone: 'warning' })
    else if (r === 'reconnect_app') out.push({ reason: r, text: 'Reconnectez votre boutique pour synchroniser le stock', vars: [], href: '/integrations', tone: 'info' })
  }
  return out
}

// ─── Plans ───────────────────────────────────────────────────────────────────────────────────────

export const PLAN_NAME: Record<Plan, string> = { essentiel: 'Essentiel', site_pct: 'Site au pourcentage', site_flat: 'Site forfait' }
/** Plans offered at the first choice: without an own website at signup, only the two Site plans. */
export function plansOffered(signupHasSite: boolean | null | undefined): Plan[] {
  return signupHasSite === false ? ['site_pct', 'site_flat'] : ['essentiel', 'site_pct', 'site_flat']
}
/** « 0,5 % » from 0.005. */
export function pctText(rate: unknown, locale = 'fr-MA'): string {
  return `${new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }).format(num(rate) * 100)} %`
}

// ─── Cost tag on paid buttons ────────────────────────────────────────────────────────────────────

/** « 1 action » / « 12 actions » for n pushes at `perPush` actions each; enough: the balance covers it. */
export function costTag(n: number, perPush: number, balance: number | null | undefined): { units: number; enough: boolean } {
  const units = Math.max(0, Math.round(n)) * Math.max(0, Math.round(perPush))
  return { units, enough: balance === null || balance === undefined ? true : balance >= units }
}

// ─── Manual confirmation ─────────────────────────────────────────────────────────────────────────

/** Statuses where the merchant decides by phone (the API's MANUAL_FROM). */
export const MANUAL_STATUSES = ['awaiting_manual_confirm', 'awaiting_ai_balance', 'unreachable', 'postponed', 'pending', 'sent'] as const
export const canDecide = (status: string | null | undefined) => (MANUAL_STATUSES as readonly string[]).includes(String(status ?? ''))
/** A recall date is required to postpone, optional when unreachable, never in the past, 60 days at most. */
export function recallError(action: ManualAction, recallAt: string | null, now = Date.now()): string | null {
  if (!recallAt) return action === 'postpone' ? 'Choisissez quand rappeler le client' : null
  const t = Date.parse(recallAt)
  if (!Number.isFinite(t)) return 'Date de rappel invalide'
  if (t < now - 60_000) return 'La date de rappel est passée'
  if (t > now + 60 * 86_400_000) return 'Rappel dans 60 jours au plus'
  return null
}

// ─── AI mode ─────────────────────────────────────────────────────────────────────────────────────

export const AI_SOURCES = ['sellio_store', 'shopify', 'youcan', 'woocommerce'] as const
export interface AiModeValue { mode: AiMode; params: Record<string, unknown> }
/** Same checks as the table's (tenant_settings): null when valid, else a French message. */
export function aiModeError(v: AiModeValue): string | null {
  const hhmm = (x: unknown) => typeof x === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(x)
  if (v.mode === 'night') return hhmm(v.params.start) && hhmm(v.params.end) && v.params.start !== v.params.end ? null : 'Indiquez une heure de début et de fin différentes'
  if (v.mode === 'percentage') { const p = v.params.pct; return Number.isInteger(p) && (p as number) >= 0 && (p as number) <= 100 ? null : 'Pourcentage entre 0 et 100' }
  if (v.mode === 'source') {
    const s = v.params.sources
    return Array.isArray(s) && s.length > 0 && s.every((x) => (AI_SOURCES as readonly string[]).includes(String(x))) ? null : 'Cochez au moins une source'
  }
  return v.mode === 'off' || v.mode === 'all' ? null : 'Mode inconnu'
}
/** Only the params of the chosen mode go to the API. */
export function aiModePayload(v: AiModeValue): AiModeValue {
  if (v.mode === 'night') return { mode: v.mode, params: { start: v.params.start, end: v.params.end } }
  if (v.mode === 'percentage') return { mode: v.mode, params: { pct: v.params.pct } }
  if (v.mode === 'source') return { mode: v.mode, params: { sources: v.params.sources } }
  return { mode: v.mode, params: {} }
}

// ─── Ledger ──────────────────────────────────────────────────────────────────────────────────────

export const LEDGER_LABEL: Record<string, string> = {
  recharge: 'Recharge', welcome_grant: 'Offre de bienvenue', admin_adjust: 'Ajustement par l’équipe Sellio',
  site_commission: 'Commission boutique Sellio', site_commission_welcome: 'Commande offerte (bienvenue)', site_commission_upsell: 'Commission sur l’offre ajoutée',
  ai_confirmation_hold: 'Confirmation par l’IA (réservé)', ai_confirmation_release: 'Confirmation par l’IA (rendu)',
  action_carrier_push: 'Envoi au transporteur', action_carrier_push_refund: 'Envoi raté (rendu)',
  migration_legacy_credit: 'Livraisons offertes converties',
}
export const ledgerLabel = (reason: string) => LEDGER_LABEL[reason] ?? reason
/** « +2,10 DH » / « −1 action(s) »: actions are whole units, the two others DH. */
export function ledgerAmount(r: Pick<LedgerRow, 'kind' | 'amount'>, locale = 'fr-MA'): string {
  const a = num(r.amount)
  const sign = a > 0 ? '+' : a < 0 ? '−' : ''
  if (r.kind === 'actions') return `${sign}${new Intl.NumberFormat(locale).format(Math.abs(a))}`
  return `${sign}${fmtDh(Math.abs(a), locale)}`
}
