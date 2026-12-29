// Pricing simulator (Facturation « Voir le simulateur », founder's ask 29 Dec 2026): what a month of Sellio costs a
// merchant for his volume and what he uses. Pure, no imports: tested with `node --test` (tests/price-simulator.test.mjs).
// Every price comes from GET /api/billing/prices (billing_settings, edited in the founder admin), never from here.
// The rules are the API's, checked in the code and the database functions on 29 Dec 2026:
//   Essentiel / Site forfait: the plan's monthly price (plan_prices_dh).
//   Site au pourcentage: site_commission_rate of the products total (delivery excluded) on EVERY order received on
//     the Sellio store (site_commission_charge: charged when the order comes in, kept if the customer cancels; not for
//     test, blacklisted or duplicate orders), rounded to the cent per order; the welcome orders are free.
//   AI confirmation: ai_confirmation_price_dh per order the customer confirms with the AI on WhatsApp (held when the AI
//     starts, given back when the order ends any other way). Every plan.
//   Actions: actions_per_carrier_push actions per parcel created at the carrier, at action_price_dh each (a failed
//     creation is given back). The only thing that spends actions; AI reading is free. Every plan.
//   Confirmatrice accounts: team_free_seats free, then team_seat_price_dh per place per month (a merchant override on
//     tenants wins: the Équipe overview gives it).

export type SimPlan = 'essentiel' | 'site_pct' | 'site_flat'
export const SIM_PLANS: readonly SimPlan[] = ['essentiel', 'site_pct', 'site_flat']
/** A month in the simulator, when the merchant types orders per day. */
export const DAYS_PER_MONTH = 30

export interface SimPrices {
  plans: { essentiel: number; site_flat: number }
  siteCommissionRate: number
  aiConfirmationPriceDh: number
  actionPriceDh: number
  /** Actions per carrier push (actionCosts.carrier_push). */
  actionsPerPush: number
  /** null: places cost nothing for this account. */
  seats: { freeSeats: number; seatPriceDh: number } | null
  minRecharge: { site_commission: number; ai_confirmation: number; actions: number }
}

export interface SimInput {
  plan: SimPlan
  /** Orders received in a month. */
  orders: number
  /** % of the orders received that the customer confirms (0 to 100). */
  confirmRate: number
  /** % of the confirmed orders the AI confirms on WhatsApp (the rest by hand: no AI fee). */
  aiShare: number
  /** % of the confirmed orders sent to the carrier from Sellio. */
  shipShare: number
  /** % of the orders received that come from the Sellio store (Site plans only; Essentiel has no Sellio store). */
  storeShare: number
  /** Average products total of a store order in DH, delivery excluded (Site au pourcentage); null: not typed. */
  basketDh: number | null
  /** Confirmatrice accounts (Équipe). */
  members: number
  /** Welcome orders left without commission (tenants.site_welcome_left). */
  welcomeLeft: number
}

export interface SimResult {
  plan: SimPlan
  counts: { received: number; confirmed: number; ai: number; shipped: number; store: number }
  /** The plan's monthly price (0 for Site au pourcentage). */
  planDh: number
  /** Site au pourcentage only (else null). total null while the basket is not typed. */
  commission: { perOrderDh: number | null; orders: number; totalDh: number | null; welcomeOrders: number; welcomeSavedDh: number | null } | null
  ai: { orders: number; priceDh: number; totalDh: number }
  actions: { count: number; priceDh: number; totalDh: number }
  seats: { paid: number; free: number; priceDh: number; totalDh: number }
  /** Everything for the month; null while the Site au pourcentage basket is missing. */
  totalDh: number | null
  /** total ÷ confirmed orders, null when none (or no total). */
  perConfirmedDh: number | null
  /** What to recharge for that month, each at least the wallet's minimum (0: nothing to recharge). */
  recharges: { ai_confirmation: number; actions: number; site_commission: number }
}

const n = (v: unknown) => { const x = Number(v); return Number.isFinite(x) ? x : 0 }
const clampPct = (v: unknown) => Math.min(100, Math.max(0, n(v)))
const whole = (v: unknown) => Math.max(0, Math.round(n(v)))
const cents = (dh: number) => Math.round(dh * 100)
const dh = (c: number) => c / 100

/** The API's commissionFee: round(base × rate, 2), half away from zero, worked in cents (99 DH × 0,5 % = 0,50). */
export function commissionFee(base: number, rate: number): number {
  if (!(base > 0) || !(rate > 0)) return 0
  return Math.round(Number((Math.round(base * 100) * rate).toFixed(6))) / 100
}

/** Orders per month from what the merchant typed: per day × 30, or per month as is. */
export function monthlyOrders(value: unknown, per: 'day' | 'month'): number {
  return whole(per === 'day' ? n(value) * DAYS_PER_MONTH : n(value))
}

/** A recharge that covers `costDh`: the cost itself, at least the wallet's minimum; 0 when nothing is spent. */
export function rechargeFor(costDh: number, min: number): number {
  if (!(costDh > 0)) return 0
  return dh(Math.max(cents(costDh), cents(Math.max(0, n(min)))))
}

/** One month of Sellio for `i` at `p`. */
export function simulate(i: SimInput, p: SimPrices): SimResult {
  const received = whole(i.orders)
  const confirmed = Math.round(received * clampPct(i.confirmRate) / 100)
  const ai = Math.round(confirmed * clampPct(i.aiShare) / 100)
  const shipped = Math.round(confirmed * clampPct(i.shipShare) / 100)
  const store = i.plan === 'essentiel' ? 0 : Math.round(received * clampPct(i.storeShare) / 100)

  const planDh = i.plan === 'essentiel' ? n(p.plans.essentiel) : i.plan === 'site_flat' ? n(p.plans.site_flat) : 0

  let commission: SimResult['commission'] = null
  if (i.plan === 'site_pct') {
    const basket = i.basketDh !== null && Number.isFinite(i.basketDh) && i.basketDh >= 0 ? i.basketDh : null
    const fee = basket === null ? null : commissionFee(basket, n(p.siteCommissionRate))
    const welcome = Math.min(store, whole(i.welcomeLeft))
    commission = {
      perOrderDh: fee, orders: store, totalDh: store === 0 ? 0 : fee === null ? null : dh(cents(fee) * store),
      welcomeOrders: welcome, welcomeSavedDh: fee === null ? null : dh(cents(fee) * welcome),
    }
  }

  const aiPrice = n(p.aiConfirmationPriceDh)
  const aiTotal = dh(cents(aiPrice) * ai)
  const actionCount = shipped * whole(p.actionsPerPush)
  const actionPrice = n(p.actionPriceDh)
  const actionsTotal = dh(cents(actionPrice) * actionCount)

  const members = whole(i.members)
  const seatPrice = p.seats ? n(p.seats.seatPriceDh) : 0
  const freeSeats = p.seats ? whole(p.seats.freeSeats) : members
  const paidSeats = seatPrice > 0 ? Math.max(0, members - freeSeats) : 0
  const seatsTotal = dh(cents(seatPrice) * paidSeats)

  const commissionCents = commission ? (commission.totalDh === null ? null : cents(commission.totalDh)) : 0
  const totalCents = commissionCents === null ? null : cents(planDh) + commissionCents + cents(aiTotal) + cents(actionsTotal) + cents(seatsTotal)
  const totalDh = totalCents === null ? null : dh(totalCents)

  return {
    plan: i.plan,
    counts: { received, confirmed, ai, shipped, store },
    planDh, commission,
    ai: { orders: ai, priceDh: aiPrice, totalDh: aiTotal },
    actions: { count: actionCount, priceDh: actionPrice, totalDh: actionsTotal },
    seats: { paid: paidSeats, free: Math.min(members, freeSeats), priceDh: seatPrice, totalDh: seatsTotal },
    totalDh,
    perConfirmedDh: totalCents === null || confirmed === 0 ? null : Math.round(totalCents / confirmed) / 100,
    recharges: {
      ai_confirmation: rechargeFor(aiTotal, p.minRecharge.ai_confirmation),
      actions: rechargeFor(actionsTotal, p.minRecharge.actions),
      site_commission: commission?.totalDh ? rechargeFor(commission.totalDh, p.minRecharge.site_commission) : 0,
    },
  }
}

/**
 * The three plans side by side for the same use, and the cheapest one that fits: Essentiel never publishes the
 * Sellio store, so it fits only when no order comes from it; the Site plans are for the Sellio store, so they fit only
 * when some orders come from it. A Site au pourcentage total needs the basket.
 */
export function comparePlans(i: Omit<SimInput, 'plan'>, p: SimPrices): { rows: Array<{ plan: SimPlan; totalDh: number | null; fits: boolean }>; best: SimPlan | null } {
  const rows = SIM_PLANS.map((plan) => ({ plan, totalDh: simulate({ ...i, plan }, p).totalDh, fits: plan === 'essentiel' ? clampPct(i.storeShare) === 0 : clampPct(i.storeShare) > 0 }))
  let best: SimPlan | null = null
  let bestCents = Infinity
  for (const r of rows) {
    if (!r.fits || r.totalDh === null) continue
    const c = cents(r.totalDh)
    if (c < bestCents) { bestCents = c; best = r.plan }
  }
  // A missing basket leaves Site au pourcentage unknown: no « cheapest » while it could be the one.
  if (rows.some((r) => r.fits && r.totalDh === null)) best = null
  return { rows, best }
}

/** Starting values from the merchant's last 30 days (Analytiques funnel); null when there are too few orders. */
export function prefillFromFunnel(f: { received: number; confirmed: number; shipped: number } | null | undefined, days = 30): { perDay: number; confirmRate: number; shipShare: number } | null {
  if (!f || !(f.received >= 10)) return null
  const perDay = Math.max(1, Math.round(f.received / Math.max(1, days)))
  const confirmRate = Math.round(Math.min(100, (f.confirmed / f.received) * 100))
  const shipShare = f.confirmed > 0 ? Math.round(Math.min(100, (f.shipped / f.confirmed) * 100)) : 100
  return { perDay, confirmRate, shipShare }
}
