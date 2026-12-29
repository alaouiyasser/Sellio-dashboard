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
  subscription: {
    state: PlanState; plan: Plan | null; periodEnd: string | null; graceEnd: string | null; daysLeft: number | null; paymentDeclared: boolean
    /** One formula change per 7 days: when the next one is allowed (ISO), null = now. Absent from an older API. */
    nextChangeAt?: string | null
  }
  pendingPlanChange: { plan: Plan; from: string | null } | null
}
export type BillingState =
  /** wallets: flag off again after the launch while a balance is not 0 (shown read only). */
  | { model: 'legacy'; wallets?: Wallets }
  | { model: 'modular'; wallets: Wallets; state: PlanState; subscription: Subscription | null; banner: Banner; signupHasSite: boolean | null; siteWelcomeLeft: number
      /** The founder activated the account: Site 0,5 % starts on the merchant's choice, a monthly plan is paid right away. */
      accountActivated?: boolean }
export interface Prices {
  plans: { essentiel: number; site_flat: number; site_pct_rate: number }
  siteCommissionRate: number
  aiConfirmationPriceDh: number
  actionPriceDh: number
  minRecharge: { site_commission: number; ai_confirmation: number; actions: number }
  actionCosts: { carrier_push: number }
  graceDays: number
  /** Confirmatrice places (global setting; a merchant override comes with the Équipe overview). Null before the SQL. */
  team?: { freeSeats: number; seatPriceDh: number } | null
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

/**
 * Confirmatrice places (founder, 20 Dec 2026): new places and places renewed, for the same months, at the
 * merchant's price per place per month. Never paid from a balance; the API prices the line again.
 */
export interface CartTeam { newSeats: number; renewIds: string[]; months: number; seatPriceDh: number }
/** A wallet line (amount typed, '' = not in the cart), the months of the plan (0 = not in the cart), the places. */
export interface CartInput { amounts: Partial<Record<WalletKind, string>>; months: number; planPriceDh: number | null; transferRef: string; team?: CartTeam | null }
export interface CartLine { kind: WalletKind; amount_dh: number }
/** How many places the line pays (new + renewed). */
export const cartTeamSeats = (t: CartTeam | null | undefined) => (t ? t.newSeats + t.renewIds.length : 0)
/** The places as one amount: price × places × months, rounded to the cent. */
export function cartTeamAmount(c: Pick<CartInput, 'team'>): number {
  const t = c.team
  return t && cartTeamSeats(t) > 0 && t.months > 0 ? Math.round(t.seatPriceDh * cartTeamSeats(t) * t.months * 100) / 100 : 0
}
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
export function cartTotal(c: Pick<CartInput, 'amounts' | 'months' | 'planPriceDh' | 'team'>): number {
  const cents = cartLines(c).reduce((s, l) => s + (Number.isFinite(l.amount_dh) && l.amount_dh > 0 ? Math.round(l.amount_dh * 100) : 0), 0)
  return (cents + Math.round(cartPlanAmount(c) * 100) + Math.round(cartTeamAmount(c) * 100)) / 100
}
/** The cart before the payment step (no reference yet): French message (for tx) and values, or null. */
export function cartItemsError(c: Omit<CartInput, 'transferRef'>, prices: Prices | null): { msg: string; vars?: (string | number)[] } | null {
  const lines = cartLines(c)
  const seats = cartTeamSeats(c.team)
  if (!lines.length && c.months <= 0 && !seats) return { msg: 'Ajoutez au moins un élément au panier' }
  if (!Number.isInteger(c.months) || c.months < 0 || c.months > 12) return { msg: 'Nombre de mois invalide (1 à 12)' }
  if (c.team && (!Number.isInteger(c.team.newSeats) || c.team.newSeats < 0 || c.team.newSeats > 50)) return { msg: 'Nombre de places invalide (0 à 50)' }
  if (c.team && seats > 0 && (!Number.isInteger(c.team.months) || c.team.months < 1 || c.team.months > 12)) return { msg: 'Nombre de mois invalide (1 à 12)' }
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
/** The body of POST /api/billing/transfers. The places carry no price: the API computes it. */
export function cartPayload(c: CartInput): { transfer_ref: string; lines: CartLine[]; plan_months: number; team?: { new_seats: number; renew_seats: string[]; months: number } } {
  return {
    transfer_ref: c.transferRef.trim(), lines: cartLines(c).map((l) => ({ kind: l.kind, amount_dh: Math.round(l.amount_dh * 100) / 100 })), plan_months: c.months,
    ...(c.team && cartTeamSeats(c.team) > 0 && { team: { new_seats: c.team.newSeats, renew_seats: [...c.team.renewIds], months: c.team.months } }),
  }
}

// ─── Banner ──────────────────────────────────────────────────────────────────────────────────────

export interface BannerLine { reason: BannerReason; text: string; vars: (string | number)[]; href: string; tone: 'danger' | 'warning' | 'info' }
/** One line per reason, most urgent first, as the API orders them. */
export function bannerLines(b: Banner | null | undefined, activated = false): BannerLine[] {
  if (!b) return []
  const s = b.subscription
  const out: BannerLine[] = []
  for (const r of b.reasons) {
    if (r === 'plan_required') out.push({ reason: r, text: 'Choisissez votre formule pour continuer', vars: [], href: '/billing', tone: 'danger' })
    else if (r === 'plan_pending_activation') {
      // Activated account: a monthly plan waits for its payment (the founder checks the transfer), not for a call.
      if (activated && s.paymentDeclared) out.push({ reason: r, text: 'Paiement de votre formule en vérification par l’équipe Sellio', vars: [], href: '/billing', tone: 'info' })
      else if (activated) out.push({ reason: r, text: 'Payez le premier mois de votre formule pour l’activer', vars: [], href: '/billing?pay=plan', tone: 'warning' })
      else out.push({ reason: r, text: 'Formule choisie : en attente d’activation par l’équipe Sellio', vars: [], href: '/billing', tone: 'info' })
    }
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

// ─── Changing or cancelling a plan (19 Dec 2026) ─────────────────────────────────────────────────
// What a click on a plan does, said before it is sent: when it applies, what it costs, what is lost. The rules
// are the API's (choosePlan, cancelPending); the API checks them again. Texts are French keys with their values.

export interface Msg { msg: string; vars?: (string | number)[] }
export interface PlanCtx {
  state: PlanState; plan: Plan | null; pendingPlan?: Plan | null; periodEnd?: string | null
  /** The founder activated the account (founder, 26 Dec 2026): Site 0,5 % starts at once, a monthly plan is paid first. */
  activated?: boolean
  /** A plan transfer waits for the founder: the plan cannot change before it is validated or refused. */
  paymentDeclared?: boolean
  /** One formula change per 7 days (ISO of the next allowed change, null = now). */
  nextChangeAt?: string | null
  /** YYYY-MM-DD, Casablanca. */
  today: string
}
/** Formats the values: money, a day, a rate. */
export interface PlanFmt { dh: (n: number) => string; date: (day: string) => string; pct: (rate: number) => string }
export type PlanChangeKind = 'choose' | 'replace_choice' | 'next_month' | 'essentiel_now' | 'site_pct_now' | 'request'
export interface PlanChange {
  kind: PlanChangeKind
  /** The word the API wants for a change that applies at once and loses paid days. */
  confirm: string | null
  title: Msg; lines: Msg[]; cta: string
  /** warning: applies at once and cannot be undone by a click. */
  tone: 'brand' | 'warning'
}

/** The cost of a plan in one line. */
export function planCostLine(p: Plan, prices: Pick<Prices, 'plans' | 'siteCommissionRate'>, f: PlanFmt): Msg {
  if (p === 'site_pct') return { msg: 'Prix : {0} sur chaque commande de votre boutique Sellio (livraison non comprise), pris sur votre solde commission. Pas d’abonnement.', vars: [f.pct(prices.siteCommissionRate)] }
  return { msg: 'Prix : {0} par mois, payé par virement.', vars: [f.dh(p === 'essentiel' ? prices.plans.essentiel : prices.plans.site_flat)] }
}

/**
 * One formula change per 7 days (founder's decision, 19 Dec 2026): the moment the next change is allowed (ISO) while an
 * active formula changed less than 7 days ago, else null. A choice not activated yet is never limited.
 */
export function planChangeCooldown(ctx: Pick<PlanCtx, 'state' | 'nextChangeAt'>, now = Date.now()): string | null {
  if (ctx.state === 'none' || ctx.state === 'setup' || !ctx.nextChangeAt) return null
  const t = Date.parse(ctx.nextChangeAt)
  return Number.isFinite(t) && t > now ? ctx.nextChangeAt : null
}

/** Why no plan change is possible now (a French key), or null. */
export function planChangeBlocked(ctx: PlanCtx): string | null {
  if (ctx.paymentDeclared && ctx.state !== 'none') return 'Un virement pour votre formule attend la validation de l’équipe Sellio : la formule ne peut pas changer avant.'
  return null
}

/** What choosing `to` does from ctx, or null when nothing changes (the plan already chosen or asked for). */
export function planChange(ctx: PlanCtx, to: Plan, prices: Pick<Prices, 'plans' | 'siteCommissionRate' | 'graceDays'>, f: PlanFmt): PlanChange | null {
  const name = (p: Plan) => PLAN_NAME[p]
  const cost = planCostLine(to, prices, f)
  const paidUntil = ctx.periodEnd && ctx.periodEnd >= ctx.today ? ctx.periodEnd : null
  // After the founder's activation: when the plan starts (Site 0,5 % now, a monthly plan once its transfer is checked).
  const startLines = (p: Plan): Msg[] => p === 'site_pct'
    ? [{ msg: 'La formule commence tout de suite : vous pouvez travailler avec Sellio et publier votre boutique.' }]
    : [{ msg: 'Vous payez le premier mois maintenant, par virement.' }, { msg: 'La formule s’active dès que l’équipe Sellio a vérifié votre virement.' }]
  const ctaFor = (p: Plan, base: string) => (ctx.activated && p !== 'site_pct' ? 'Choisir et payer' : base)
  if (!ctx.plan || ctx.state === 'none') {
    return { kind: 'choose', confirm: null, tone: 'brand', cta: ctaFor(to, 'Choisir cette formule'),
      title: { msg: 'Choisir la formule {0} ?', vars: [name(to)] },
      lines: [cost, ...(ctx.activated ? startLines(to) : [{ msg: 'Rien n’est payé maintenant : l’équipe Sellio vous appelle pour activer la formule.' }])] }
  }
  if (to === ctx.plan || to === ctx.pendingPlan) return null
  if (ctx.state === 'setup') {
    return { kind: 'replace_choice', confirm: null, tone: 'brand', cta: ctaFor(to, 'Remplacer ma demande'),
      title: { msg: 'Remplacer {0} par {1} ?', vars: [name(ctx.plan), name(to)] },
      lines: [cost, { msg: 'Votre demande {0} est annulée. Rien n’a été payé.', vars: [name(ctx.plan)] },
        ...(ctx.activated ? startLines(to) : [{ msg: 'L’équipe Sellio vous appelle pour activer la nouvelle formule.' }])] }
  }
  if (ctx.plan !== 'essentiel' && to === 'essentiel') {
    const lines: Msg[] = [cost, { msg: 'L’Essentiel commence aujourd’hui.' }]
    if (ctx.plan === 'site_flat' && paidUntil) lines.push({ msg: 'Les jours déjà payés de Site forfait (jusqu’au {0}) ne sont pas remboursés.', vars: [f.date(paidUntil)] })
    lines.push({ msg: 'Votre boutique Sellio doit être hors ligne : l’Essentiel ne la publie pas.' })
    lines.push(prices.graceDays > 0
      ? { msg: 'Le premier mois est à payer : sans paiement, Sellio est bloqué après {0} jour(s) de grâce (vos commandes sont gardées).', vars: [prices.graceDays] }
      : { msg: 'Le premier mois est à payer tout de suite : Sellio est bloqué jusqu’à la validation du virement (vos commandes sont gardées).' })
    return { kind: 'essentiel_now', confirm: 'essentiel_now', tone: 'warning', cta: 'Passer à l’Essentiel', title: { msg: 'Passer à l’Essentiel maintenant ?' }, lines }
  }
  if (ctx.plan === 'essentiel' && to === 'site_pct') {
    const lines: Msg[] = [cost, { msg: 'La formule commence tout de suite, sans attendre l’équipe Sellio : vous pouvez publier votre boutique Sellio.' }]
    if (paidUntil) lines.push({ msg: 'Les jours d’Essentiel déjà payés (jusqu’au {0}) ne sont pas remboursés.', vars: [f.date(paidUntil)] })
    lines.push({ msg: 'Rechargez votre solde commission : sans solde, les commandes de votre boutique attendent.' })
    return { kind: 'site_pct_now', confirm: 'site_pct_now', tone: 'warning', cta: 'Passer à Site au pourcentage', title: { msg: 'Passer à Site au pourcentage maintenant ?' }, lines }
  }
  if (ctx.plan === 'essentiel') {
    return { kind: 'request', confirm: null, tone: 'brand', cta: 'Envoyer la demande',
      title: { msg: 'Demander la formule {0} ?', vars: [name(to)] },
      lines: [cost, { msg: 'L’équipe Sellio vous appelle pour valider le changement. Vous restez en Essentiel jusque-là.' },
        { msg: 'Les jours d’Essentiel déjà payés ne sont pas remboursés.' }] }
  }
  const lines: Msg[] = [cost, { msg: 'Vous gardez {0} jusqu’à la fin du mois.', vars: [name(ctx.plan)] }]
  if (to === 'site_flat') lines.push({ msg: 'Le premier mois de Site forfait est à payer par virement.' })
  return { kind: 'next_month', confirm: null, tone: 'brand', cta: 'Programmer le changement',
    title: { msg: 'Passer à {0} le 1er du mois prochain ?', vars: [name(to)] }, lines }
}

/** « Annuler ma demande »: what it cancels, or null when nothing waits. */
export function pendingCancel(ctx: PlanCtx): { title: Msg; lines: Msg[]; cta: string } | null {
  if (ctx.state === 'setup' && ctx.plan) {
    return { cta: 'Annuler ma demande', title: { msg: 'Annuler votre demande {0} ?', vars: [PLAN_NAME[ctx.plan]] },
      lines: [{ msg: 'Rien n’a été payé et rien ne sera facturé.' }, { msg: 'Vous choisissez ensuite la formule qui vous convient.' }] }
  }
  if (ctx.plan && ctx.pendingPlan && ctx.state !== 'none' && ctx.state !== 'setup') {
    return { cta: 'Annuler le changement', title: { msg: 'Annuler le passage à {0} ?', vars: [PLAN_NAME[ctx.pendingPlan]] },
      lines: [{ msg: 'Vous gardez votre formule {0}.', vars: [PLAN_NAME[ctx.plan]] }] }
  }
  return null
}

/** The message after a plan call (choosePlan / cancelPending), by the API's action. */
export function planActionText(action: string, plan: Plan, from: string | null | undefined, f: Pick<PlanFmt, 'date'>, pay = false): Msg | null {
  switch (action) {
    case 'activated': return { msg: 'Formule {0} active : vous pouvez travailler avec Sellio.', vars: [PLAN_NAME[plan]] }
    case 'chosen': return pay ? { msg: 'Formule {0} choisie : payez le premier mois pour l’activer.', vars: [PLAN_NAME[plan]] }
      : { msg: 'Formule {0} choisie : l’équipe Sellio vous appelle pour l’activer.', vars: [PLAN_NAME[plan]] }
    case 'pending_changed': return pay ? { msg: 'Demande remplacée par {0} : payez le premier mois pour l’activer.', vars: [PLAN_NAME[plan]] }
      : { msg: 'Demande remplacée par {0}. Rien n’a été payé.', vars: [PLAN_NAME[plan]] }
    case 'choice_canceled': return { msg: 'Demande {0} annulée. Rien n’a été payé.', vars: [PLAN_NAME[plan]] }
    case 'switch_requested': return from ? { msg: 'Passage à {0} prévu le {1}.', vars: [PLAN_NAME[plan], f.date(from)] } : { msg: 'Changement prévu le 1er du mois prochain.' }
    case 'switch_cleared': return { msg: 'Changement annulé : vous gardez votre formule.' }
    case 'upgrade_requested': return { msg: 'Demande envoyée : l’équipe Sellio vous appelle pour activer la formule Site.' }
    case 'switched_to_essentiel': return { msg: 'Vous êtes maintenant en Essentiel.' }
    case 'switched_to_site_pct': return { msg: 'Vous êtes maintenant en Site au pourcentage.' }
    default: return null
  }
}

/**
 * The undo offered after a plan call, as the call that puts things back, or null: a change applied at once
 * (Site ↔ Essentiel now) has none: going back is another change with its own confirmation.
 */
export function planUndo(action: string, plan: Plan, previous: Plan | null, currentPlan: Plan | null): { call: 'choose'; plan: Plan } | { call: 'cancel' } | null {
  if (action === 'chosen' || action === 'switch_requested' || action === 'upgrade_requested') return { call: 'cancel' }
  if ((action === 'pending_changed' || action === 'choice_canceled') && previous) return { call: 'choose', plan: previous }
  // Asking again for a cleared request; not Essentiel → Site au pourcentage, which applies at once.
  if (action === 'switch_cleared' && !(currentPlan === 'essentiel' && plan === 'site_pct')) return { call: 'choose', plan }
  return null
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
  team_seat: 'Utilisateur (un mois)', team_seat_refund: 'Utilisateur (rendu)',
}
export const ledgerLabel = (reason: string) => LEDGER_LABEL[reason] ?? reason
/** « +2,10 DH » / « −1 action(s) »: actions are whole units, the two others DH. */
export function ledgerAmount(r: Pick<LedgerRow, 'kind' | 'amount'>, locale = 'fr-MA'): string {
  const a = num(r.amount)
  const sign = a > 0 ? '+' : a < 0 ? '−' : ''
  if (r.kind === 'actions') return `${sign}${new Intl.NumberFormat(locale).format(Math.abs(a))}`
  return `${sign}${fmtDh(Math.abs(a), locale)}`
}

/**
 * What Sellio cost on one order once everything settled (founder, 23 Dec 2026: « ytla3 flakhr cost dyal colis safi »):
 * DH (commission, AI confirmation; a hold given back cancels out) and actions (each refused send given back).
 * Positive numbers = cost. The ledger itself keeps every line.
 */
export function orderNetCost(fees: Array<Pick<LedgerRow, 'kind' | 'amount'>>): { dh: number; actions: number } {
  let dh = 0, actions = 0
  for (const f of fees) {
    const a = num(f.amount)
    if (f.kind === 'actions') actions -= a
    else dh -= a
  }
  const r2 = (n: number) => Math.round(n * 100) / 100
  return { dh: Math.max(0, r2(dh)), actions: Math.max(0, Math.round(actions)) }
}
