// « Sellio Confirm », the phone confirmation app (/confirm): pure helpers (tested in tests/confirm.test.mjs).
// The API side is apps/api/src/modules/team (routes /api/confirm/* and /api/team/*).

export type Outcome = 'confirm' | 'cancel' | 'unreachable' | 'postpone'

export interface QueueCard {
  id: string; ref: string | null; status: string; createdAt: string; recallAt: string | null; attempts: number
  name: string; phone: string; city: string; products: string; total: number; currency: string
  busyBy: string | null; mine: boolean; assignedTo?: string | null
  /** The first product's photo (null = none). Absent from an older API. */
  image?: string | null
  /** The other open orders of the same customer (each stays its own order). Absent from an older API. */
  siblings?: string[]
  /** More returns than deliveries with this shop: shown, and lower in the list. Absent from an older API. */
  risky?: boolean
}
export interface DoneCard {
  id: string; ref: string | null; outcome: 'confirmed' | 'canceled' | 'unreachable' | 'postponed'; at: string; status: string
  name: string; phone: string; city: string; total: number; shipped: boolean; carrier: string | null
}
export interface DayStats { calls: number; confirmed: number; canceled: number; unreachable: number; postponed: number; confirmRate: number | null }
export interface QueueData {
  me: { name: string; isOwner: boolean; canShip: boolean; shop: string; role?: RoleKey | 'owner'; perms?: PermissionKey[]; tabs?: AppTab[] }
  todo: QueueCard[]; recall: QueueCard[]; today: DayStats; done: DoneCard[]
  /** Orders the AI agent is confirming on WhatsApp (under an hour): shown apart, with when they come to « À appeler ». Absent from an older API. */
  ai?: (QueueCard & { teamAt: string })[]
  /** Parcels that need a follow-up call (the « Livraison » badge). Absent from an older API. */
  problems?: number
}
/** « dans 51 min »: minutes until an order the AI is confirming comes to the team (at least 1). */
export const minutesUntil = (iso: string, now = Date.now()) => Math.max(1, Math.ceil((Date.parse(iso) - now) / 60_000))
export interface CustomerSummary {
  previousOrders: number; delivered: number; returned: number; cancelled: number; deliveryRate: number | null; blocked: boolean
  last: { at: string; status: string; total: number; products: string }[]
}
export interface OrderDetail extends QueueCard {
  address: string; cityRaw: string
  /** The buyer's « Note pour le livreur » (Sellio store form); null = none. Absent from an older API. */
  customerNote?: string | null
  items: { name: string; quantity: number; price: number; variant: string | null; image?: string | null; /** name of the pack this article was sold in */ pack?: string | null }[]
  shippingFee: number | null; source: string | null; decidable: boolean; shipped: boolean; carrier: string | null
  calls: { outcome: string; note: string | null; recallAt: string | null; at: string; by: string }[]
  customer: CustomerSummary | null
}

/** Seconds during which a decision can still be taken back before it is sent. */
export const UNDO_MS = 5000
/** The lock lasts 10 minutes on the API; renewed every 4 minutes while the call screen is open. */
export const CLAIM_RENEW_MS = 4 * 60_000
/** The queue is read again every 20 seconds while the app is open (and when it comes back to the front). */
export const REFRESH_MS = 20_000

/** tel: link with only digits and +. */
export const telHref = (phone: string) => `tel:${String(phone ?? '').replace(/[^\d+]/g, '')}`

/** Moroccan number for wa.me: 06… / 07… / +212… / 00212… → 2126…; anything else: its digits. Null when too short. */
export function waNumber(phone: string): string | null {
  let d = String(phone ?? '').replace(/\D/g, '')
  if (d.startsWith('00')) d = d.slice(2)
  if (/^0[5-7]\d{8}$/.test(d)) d = `212${d.slice(1)}`
  return d.length >= 9 ? d : null
}

/** The greeting the confirmatrice sends on WhatsApp before calling (Darija, Latin letters, editable in WhatsApp). */
export function waText(name: string, shop: string, products: string): string {
  const who = name ? ` ${name.split(' ')[0]}` : ''
  const from = shop ? ` mn ${shop}` : ''
  const what = products ? ` 3la ${products}` : ''
  return `Salam${who}, m3ak l'équipe${from}. Bghina nconfirmiw m3ak la commande dyalk${what}. Wach n9dro n3aytou lik daba?`
}

export function waHref(phone: string, text: string): string | null {
  const n = waNumber(phone)
  return n ? `https://wa.me/${n}?text=${encodeURIComponent(text)}` : null
}

/** Recall presets, from `now` (device time): in 1 h, in 3 h, this evening 19:00 (tomorrow when past 18:00), tomorrow 10:00. */
export function recallPresets(now = new Date()): { key: 'h1' | 'h3' | 'evening' | 'tomorrow'; at: Date }[] {
  const plus = (min: number) => new Date(now.getTime() + min * 60_000)
  const at = (dayOffset: number, h: number) => { const d = new Date(now); d.setDate(d.getDate() + dayOffset); d.setHours(h, 0, 0, 0); return d }
  const evening = now.getHours() >= 18 ? at(1, 19) : at(0, 19)
  return [
    { key: 'h1', at: plus(60) },
    { key: 'h3', at: plus(180) },
    { key: 'evening', at: evening },
    { key: 'tomorrow', at: at(1, 10) },
  ]
}

/** « Annuler » reasons (one tap); the French label is saved as the call's note. */
export const CANCEL_REASONS = [
  'Ne veut plus la commande',
  'Prix trop cher',
  'Commande en double',
  'Commande par erreur',
  'Faux numéro',
  'Ville non livrée',
] as const

/** « 5 min », « 2 h », « 3 j » since a date (positive) — short, for the cards. */
export function since(iso: string | null | undefined, now = Date.now()): string {
  const t = iso ? Date.parse(iso) : NaN
  if (!Number.isFinite(t)) return ''
  const min = Math.max(0, Math.round((now - t) / 60_000))
  if (min < 1) return '1 min'
  if (min < 60) return `${min} min`
  const h = Math.floor(min / 60)
  if (h < 24) return `${h} h`
  return `${Math.floor(h / 24)} j`
}

/** Customer badge tone: blocked or 2+ returns = danger; delivered before = good; first order = new. */
export function customerTone(c: CustomerSummary | null): 'danger' | 'warning' | 'good' | 'new' {
  if (!c || c.previousOrders === 0) return 'new'
  if (c.blocked || c.returned >= 2) return 'danger'
  if (c.returned > 0 && (c.deliveryRate ?? 100) < 50) return 'warning'
  return c.delivered > 0 ? 'good' : 'warning'
}

/** The body of a decision for POST /api/confirm/orders/:id/decide. */
export function decisionBody(action: Outcome, opts: { recallAt?: Date | null; note?: string | null } = {}) {
  return {
    action,
    recallAt: opts.recallAt ? opts.recallAt.toISOString() : null,
    note: opts.note ? String(opts.note).slice(0, 500) : null,
  }
}

/** The next card after deciding one: the following one in the list, else the previous, else none. */
export function nextAfter(list: { id: string }[], id: string): string | null {
  const i = list.findIndex((c) => c.id === id)
  if (i < 0) return list[0]?.id ?? null
  return list[i + 1]?.id ?? list[i - 1]?.id ?? null
}

/** Money as « 349 DH » / « 99,50 DH ». */
export function money(n: number, currency = 'MAD'): string {
  const cur = !currency || currency === 'MAD' ? 'DH' : currency
  const s = Number.isInteger(n) ? String(n) : n.toFixed(2).replace('.', ',')
  return `${s} ${cur}`
}

// ─── Merchant « Équipe » page ─────────────────────────────────────────────────────────────────────────────────

export const MEMBER_STATUS: Record<string, { label: string; tone: 'success' | 'brand' | 'warning' | 'muted' }> = {
  active: { label: 'Active', tone: 'success' },
  invited: { label: 'Invitation envoyée', tone: 'brand' },
  suspended: { label: 'Suspendue', tone: 'warning' },
  disabled: { label: 'Supprimée', tone: 'muted' },
}

/** The WhatsApp message the merchant sends with the invite link (Darija, Latin letters). */
export function inviteText(name: string, shop: string, link: string): string {
  const first = name.split(' ')[0] || name
  return `Salam ${first}, hada lien dyal l'app Confirmation${shop ? ` dyal ${shop}` : ''} bach tkhdmi 3la les commandes mn tlifoun:\n${link}\nHlih, khtari mot de passe, w mn b3d dkhli b numéro dyalk. Lien kaykhdem 7 iyam, mrra wa7da.`
}

/** « 1 gratuite, puis 99 DH / mois » for the pricing line (the numbers come from the API). */
export function seatSummary(p: { freeSeats: number; seatPriceDh: number; billed: boolean }): { free: number; price: number | null } {
  return { free: p.freeSeats, price: p.billed && p.seatPriceDh > 0 ? p.seatPriceDh : null }
}

/** Members shown on the page: every one but the removed ones, active first, then invited, then suspended. */
export function visibleMembers<T extends { status: string; created_at: string }>(list: T[]): T[] {
  const rank: Record<string, number> = { active: 0, invited: 1, suspended: 2 }
  return list.filter((m) => m.status !== 'disabled').sort((a, b) => (rank[a.status] ?? 3) - (rank[b.status] ?? 3) || a.created_at.localeCompare(b.created_at))
}

/** Facturation: the cart opened on the places (Équipe « Acheter une place », the reminders). */
export const BUY_SEAT_HREF = '/billing?team=1'

/** Places worth renewing now: ended, or ending within `days` days (default 7). Held places first. */
export function seatsToRenew<T extends { paid_until: string; member: unknown }>(seats: T[], today: string, days = 7): T[] {
  const d = new Date(`${today}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + days)
  const limit = d.toISOString().slice(0, 10)
  return seats.filter((s) => s.paid_until <= limit).sort((a, b) => Number(!!b.member) - Number(!!a.member) || a.paid_until.localeCompare(b.paid_until))
}

/** Today in Casablanca (YYYY-MM-DD), the day the API counts places by. */
export function casablancaToday(now = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Casablanca', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now)
}

// ─── Users, roles and permissions (founder, 20 Dec 2026) ────────────────────────────────────────────────────────

export const ROLE_KEYS = ['confirmation', 'emballage', 'suivi', 'retours'] as const
export type RoleKey = (typeof ROLE_KEYS)[number]
export const PERMISSION_KEYS = ['confirm', 'edit_order', 'ship', 'pack', 'returns', 'follow'] as const
export type PermissionKey = (typeof PERMISSION_KEYS)[number]
/** The tabs of the team app; each user sees only those of her permissions (the API says which). */
export type AppTab = 'todo' | 'recall' | 'pack' | 'follow' | 'returns' | 'today'

export const ROLE_LABEL: Record<RoleKey | 'owner', string> = {
  confirmation: 'Confirmation', emballage: 'Emballage', suivi: 'Suivi livraison', retours: 'Retours', owner: 'Propriétaire',
}
export const PERMISSION_LABEL: Record<PermissionKey, string> = {
  confirm: 'Appeler et confirmer les commandes',
  edit_order: 'Corriger le nom, l’adresse et la ville',
  ship: 'Envoyer les commandes au livreur (1 action par colis)',
  pack: 'Emballer : scanner l’étiquette du transporteur',
  returns: 'Scanner les colis retournés',
  follow: 'Suivi : appeler les clients des colis en livraison',
}
/** Same defaults as the API (team-rules.ts ROLE_DEFAULTS). */
export const ROLE_DEFAULTS: Record<RoleKey, PermissionKey[]> = {
  confirmation: ['confirm', 'edit_order'], emballage: ['pack', 'returns'], suivi: ['follow'], retours: ['returns'],
}
/** A stored role as the dashboard shows it: the old « confirmatrice » (before the roles SQL) or anything unknown → confirmation. */
export const roleKey = (r: unknown): RoleKey => ((ROLE_KEYS as readonly unknown[]).includes(r) ? (r as RoleKey) : 'confirmation')
/** The tabs a user's permissions open, in the app's order (the merchant: all). */
export function tabsFor(perms: readonly PermissionKey[]): AppTab[] {
  const t: AppTab[] = []
  if (perms.includes('confirm')) t.push('todo', 'recall')
  if (perms.includes('pack')) t.push('pack')
  if (perms.includes('follow')) t.push('follow')
  if (perms.includes('returns')) t.push('returns')
  t.push('today')
  return t
}
/** Permissions in the fixed order, without duplicates or unknown keys. */
export const sortPerms = (ps: readonly string[]): PermissionKey[] => PERMISSION_KEYS.filter((p) => ps.includes(p))

// ─── Estimated call time ────────────────────────────────────────────────────────────────────────────────────────

/**
 * A web app cannot read the phone's call log, so the call time is an ESTIMATE: from the tap on « Appeler » to the
 * result, counted only when the app went to the background after the tap (the dialer opened). Capped at one hour.
 */
export function callTiming(startedAt: number | null, wentHidden: boolean, now = Date.now()): { callMs: number; callStartedAt: string } | null {
  if (startedAt == null || !wentHidden) return null
  const ms = now - startedAt
  if (!(ms >= 0) || ms > 3_600_000) return null
  return { callMs: Math.round(ms), callStartedAt: new Date(startedAt).toISOString() }
}

/** « 1 h 05 », « 12 min », « 45 s » for durations. */
export function fmtDuration(ms: number | null | undefined): string {
  if (ms == null || !Number.isFinite(ms)) return '—'
  const s = Math.round(ms / 1000)
  if (s < 60) return `${s} s`
  const m = Math.round(s / 60)
  if (m < 60) return `${m} min`
  return `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}`
}
export const fmtMinutes = (min: number | null | undefined) => (min == null ? '—' : fmtDuration(min * 60_000))
export const pct = (v: number | null | undefined) => (v == null ? '—' : `${v} %`)

// ─── Packing, follow-up ─────────────────────────────────────────────────────────────────────────────────────────

export interface PackCard {
  id: string; ref: string | null; name: string; phone: string; city: string; carrier: string | null; tracking: string | null
  createdAt: string; packedAt: string | null; total: number; currency: string
  items: { name: string; quantity: number; variant: string | null; image?: string | null; pack?: string | null }[]
}
export interface FollowCard {
  id: string; ref: string | null; status: string; deliveryStatus: string | null; carrier: string | null; tracking: string | null
  name: string; phone: string; city: string; total: number; currency: string; products: string; since: string
  lastCall: { outcome: FollowOutcome; note: string | null; at: string } | null
  /** Why it needs a call (null = on its way) and days on the road. Absent from an older API. */
  problem?: DeliveryProblem | null; days?: number
  /** The first product's photo (null = none). Absent from an older API. */
  image?: string | null
}

// ─── Problèmes de livraison (founder, 22 Dec 2026) ─────────────────────────────────────────────────────────────

export type DeliveryProblem = 'declared' | 'attempt' | 'carrier_cancel' | 'stuck'
export const PROBLEM_LABEL: Record<DeliveryProblem, string> = {
  declared: 'Problème signalé', attempt: 'Le livreur n’a pas pu livrer', carrier_cancel: 'Annulé par le transporteur', stuck: 'Sans nouvelles du transporteur',
}
/** The message the team copies to the carrier's WhatsApp or agency (carriers have no API to ask for a new try). */
export function carrierRelaunchText(o: Pick<FollowCard, 'tracking' | 'name' | 'phone' | 'city'>, note = ''): string {
  return [
    'Salam, relance pour ce colis :',
    `Tracking : ${o.tracking || '—'}`,
    `Client : ${o.name || '—'} · ${o.phone || '—'} · ${o.city || '—'}`,
    note.trim() ? `Info : ${note.trim()}` : 'Le client attend son colis, merci de le relivrer.',
  ].join('\n')
}

// ─── The app's bottom bar (founder, 22 Dec 2026: one phone app for the merchant and the team) ─────────────────

export type NavKey = 'home' | 'orders' | 'confirm' | 'delivery' | 'pack' | 'returns' | 'more'
export const NAV_LABEL: Record<NavKey, string> = {
  home: 'Accueil', orders: 'Commandes', confirm: 'Confirmer', delivery: 'Livraison', pack: 'Emballer', returns: 'Retours', more: 'Plus',
}
/**
 * The merchant: Accueil, Commandes, Confirmer, Livraison, Plus (Emballer and Retours inside Plus).
 * A team user: the tabs of her permissions, then Plus (5 at most).
 */
export function navFor(me: { isOwner: boolean; perms?: readonly PermissionKey[] } | null | undefined): NavKey[] {
  if (!me) return ['confirm', 'more']
  if (me.isOwner) return ['home', 'orders', 'confirm', 'delivery', 'more']
  const p = me.perms ?? ['confirm', 'edit_order']
  const n: NavKey[] = []
  if (p.includes('confirm')) n.push('confirm')
  if (p.includes('pack')) n.push('pack')
  if (p.includes('follow')) n.push('delivery')
  if (p.includes('returns')) n.push('returns')
  n.push('more')
  return n
}
/** The app's orders list: the groups the merchant filters by (chips). */
export const ORDER_CHIPS = [
  { key: 'all', label: 'Toutes' }, { key: 'to_call', label: 'À confirmer' }, { key: 'confirmed', label: 'Confirmées' },
  { key: 'shipping', label: 'En livraison' }, { key: 'delivered', label: 'Livrées' }, { key: 'returned', label: 'Retours' }, { key: 'cancelled', label: 'Annulées' },
] as const
export type OrderChip = (typeof ORDER_CHIPS)[number]['key']
/** Text safe inside a PostgREST or() filter (no commas, parentheses or wildcards from the user). */
export const searchTerm = (q: string) => q.replace(/[,()%*\\:]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60)
/** Is this page running as the installed app (home screen icon)? */
export const isStandalone = () => typeof window !== 'undefined'
  && (window.matchMedia?.('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true)
export const isIos = () => typeof navigator !== 'undefined' && /iphone|ipad|ipod/i.test(navigator.userAgent)
export const FOLLOW_OUTCOMES = ['reached', 'unreachable', 'refused', 'rescheduled'] as const
export type FollowOutcome = (typeof FOLLOW_OUTCOMES)[number]
export const FOLLOW_LABEL: Record<FollowOutcome, string> = {
  reached: 'Joint : il attend le colis', unreachable: 'Ne répond pas', refused: 'Refuse le colis', rescheduled: 'Nouvelle date',
}

/** A scanned code as the API compares it (upper case, letters and digits only); null when unreadable. */
export function cleanScan(raw: string): string | null {
  const s = raw.toUpperCase().replace(/[^A-Z0-9]/g, '')
  return s.length >= 4 && s.length <= 64 ? s : null
}

/** Start of today in Casablanca, as an ISO instant (Performance « Aujourd’hui »). */
export function casablancaDayStartIso(now = new Date()): string {
  const day = casablancaToday(now)
  const probe = new Date(`${day}T12:00:00Z`)
  const hourThere = Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Casablanca', hour: '2-digit', hourCycle: 'h23' }).format(probe))
  return new Date(Date.parse(`${day}T00:00:00Z`) - (hourThere - 12) * 3_600_000).toISOString()
}

export const PERF_PERIODS = [{ key: 'today', label: 'Aujourd’hui' }, { key: '7', label: '7 jours' }, { key: '30', label: '30 jours' }] as const
export type PerfPeriod = (typeof PERF_PERIODS)[number]['key']
/** The ISO range of a Performance period. */
export function perfRange(p: PerfPeriod, now = new Date()): { from: string; to: string } {
  const to = now.toISOString()
  if (p === 'today') return { from: casablancaDayStartIso(now), to }
  return { from: new Date(now.getTime() - Number(p) * 86_400_000).toISOString(), to }
}

// ─── Notifications for each event (founder, 22 Dec 2026: « notifications l kol event ») ─────────────────────────

export const TEAM_PUSH_KINDS = ['new_order', 'ai_no_answer', 'recall_due', 'to_pack', 'delivery_problem', 'returned'] as const
export type TeamPushKind = (typeof TEAM_PUSH_KINDS)[number]
export const TEAM_PUSH_LABEL: Record<TeamPushKind, { title: string; hint: string }> = {
  new_order: { title: 'Nouvelle commande à confirmer', hint: 'Dès qu’une commande arrive pour l’équipe.' },
  ai_no_answer: { title: 'Pas de réponse sur WhatsApp', hint: 'Le client n’a pas répondu à l’agent IA en 1 heure.' },
  recall_due: { title: 'Heure du rappel', hint: 'Au moment prévu pour rappeler un client.' },
  to_pack: { title: 'Colis à emballer', hint: 'Quand des colis partent chez le transporteur.' },
  delivery_problem: { title: 'Problème de livraison', hint: 'Le livreur n’a pas pu livrer, ou le transporteur a annulé.' },
  returned: { title: 'Retour en route', hint: 'Un colis revient : à scanner à son arrivée.' },
}

/** The kinds to save: null when every offered kind is on (= all, also kinds added later). */
export function kindsToSave(on: TeamPushKind[], offered: TeamPushKind[]): TeamPushKind[] | null {
  const kept = offered.filter((k) => on.includes(k))
  return kept.length === offered.length ? null : kept
}

/** A notification opens /confirm?tab=…&o=…: which screen, and which order. */
export function deepLinkOf(search: string): { nav: 'pack' | 'delivery' | 'returns' | null; orderId: string | null } {
  const p = new URLSearchParams(search)
  const tab = p.get('tab')
  const o = p.get('o')
  return {
    nav: tab === 'pack' || tab === 'delivery' || tab === 'returns' ? tab : null,
    orderId: o && /^[0-9a-f-]{36}$/i.test(o) ? o : null,
  }
}

// ─── Emballage, livraison, retours: polish (week 2) ──────────────────────────────────────────────────────────────

/** Carriers of the parcels to pack, most parcels first (the packer prepares one carrier's pickup at a time). */
export function carrierCounts(list: { carrier: string | null }[]): { name: string; count: number }[] {
  const m = new Map<string, number>()
  for (const o of list) { const k = o.carrier || '—'; m.set(k, (m.get(k) ?? 0) + 1) }
  // « — » (no carrier yet) always last.
  return [...m.entries()].map(([name, count]) => ({ name, count }))
    .sort((a, b) => Number(a.name === '—') - Number(b.name === '—') || b.count - a.count || a.name.localeCompare(b.name))
}

const fold = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

/** Search in Livraison: name, city, tracking, products, or the phone (4 digits at least). */
export function matchesParcel(o: { name: string; phone: string; city: string; tracking: string | null; products: string }, q: string): boolean {
  const needle = fold(q.trim())
  if (!needle) return true
  if (fold([o.name, o.city, o.tracking ?? '', o.products].join(' ')).includes(needle)) return true
  const digits = needle.replace(/\D/g, '')
  return /^[\d\s+().-]+$/.test(needle) && digits.length >= 4 && o.phone.replace(/\D/g, '').includes(digits)
}

/** After a call result: the next problem parcel nobody called yet (in list order), else null. */
export function nextParcel<T extends { id: string; lastCall: unknown }>(problems: T[], doneId: string): T | null {
  const i = problems.findIndex((o) => o.id === doneId)
  const after = [...problems.slice(i + 1), ...problems.slice(0, Math.max(0, i))]
  return after.find((o) => o.id !== doneId && !o.lastCall) ?? null
}

/** The pack screen: every product line ticked before « Emballée » when the parcel holds several lines. */
export const packReady = (lines: number, ticked: number) => lines <= 1 || ticked >= lines

export interface ReturnCard {
  id: string; ref: string; name: string; phone: string; city: string; carrier: string | null; tracking: string | null
  days: number | null; late: boolean; total: number; reason: string | null; products: string; image: string | null
}

// ─── After « Confirmer » (founder, 22 Dec 2026) ────────────────────────────────────────────────────────────────
// Automatic sending: the parcel leaves by itself and the tracking link comes. Manual: « Envoyer au livreur » first.
// Sending the link to the customer is optional, from the person's own phone (Copier / WhatsApp). Then the next order.

export type AfterConfirmStep = 'sent' | 'sending' | 'ship' | 'scheduled' | 'merchant_ships' | 'error' | 'not_confirmed'
export interface AfterConfirmData {
  step: AfterConfirmStep; mode: 'auto' | 'scheduled' | 'manual'; scheduleTime: string | null; canShip: boolean; shipError: string | null
  tracking: string | null; carrier: string | null; share: { link: string; text: string; whatsappUrl: string; shipped: boolean } | null
}
/** While automatic sending runs: read again every 2.5 s, 40 s at most (then the link is still offered). */
export const AFTER_POLL_MS = 2500
export const AFTER_POLL_MAX_MS = 40_000
/** Only a wa.me link opens WhatsApp (the API builds it; this guards what the phone opens). */
export const safeWaUrl = (u: unknown): string | null => typeof u === 'string' && /^https:\/\/wa\.me\/\d*\?text=/.test(u) ? u : null

/**
 * Swipe between orders on the call screen, up and down like Reels (founder, 30 Dec 2026: « mn lfo9 l ta7t, b7al
 * Instagram f les reels »): up = next order, down = previous. Only from the end of the sheet (next) or its top
 * (previous), so reading a long sheet still scrolls it.
 */
export const SWIPE_MIN_PX = 80
export function swipeDir(dx: number, dy: number, edge: { atTop: boolean; atBottom: boolean } = { atTop: true, atBottom: true }): 'next' | 'prev' | null {
  if (Math.abs(dy) < SWIPE_MIN_PX || Math.abs(dy) < 1.5 * Math.abs(dx)) return null
  if (dy < 0) return edge.atBottom ? 'next' : null
  return edge.atTop ? 'prev' : null
}
/** Where the page is when a swipe starts (2 px of slack for phones that round the scroll). */
export function scrollEdge(scrollY: number, viewport: number, height: number): { atTop: boolean; atBottom: boolean } {
  return { atTop: scrollY <= 2, atBottom: scrollY + viewport >= height - 2 }
}
/** The orders around the open one in the list it came from: previous, next, and « 3 / 12 ». */
export function neighbours(list: { id: string }[], id: string): { prev: string | null; next: string | null; pos: number; total: number } {
  const i = list.findIndex((c) => c.id === id)
  if (i < 0) return { prev: null, next: null, pos: 0, total: list.length }
  return { prev: list[i - 1]?.id ?? null, next: list[i + 1]?.id ?? null, pos: i + 1, total: list.length }
}

// ─── Confirmation, week 3 picks (founder, 22 Dec 2026) ───────────────────────────────────────────────────────────

/** « Injoignable 3 fois »: how many calls this order got without an answer (shown on the card and the call screen). */
export const unreachableLabel = (attempts: number) => attempts > 0 ? attempts : null

/**
 * Double orders: the other open orders of the same customer come right after the first one in the list, so one
 * call covers them. Each card stays its own order (own products, total, decision, parcel).
 */
export function groupSiblings<T extends { id: string; siblings?: string[] }>(list: T[]): T[] {
  const byId = new Map(list.map((c) => [c.id, c]))
  const seen = new Set<string>()
  const out: T[] = []
  for (const c of list) {
    if (seen.has(c.id)) continue
    seen.add(c.id); out.push(c)
    for (const s of c.siblings ?? []) { const t = byId.get(s); if (t && !seen.has(s)) { seen.add(s); out.push(t) } }
  }
  return out
}

/** After deciding one of a customer's orders: his next open order first, else the next in the list. */
export function nextAfterWithSiblings<T extends { id: string; siblings?: string[] }>(list: T[], id: string): string | null {
  const me = list.find((c) => c.id === id)
  const twin = (me?.siblings ?? []).find((s) => s !== id && list.some((c) => c.id === s))
  return twin ?? nextAfter(list, id)
}

export interface LiveUser {
  key: string; name: string; role: string; online: boolean; lastSeen: string | null; calling: { orderId: string; name: string } | null
  minutesToday: number; lastCallAt: string | null; today: DayStats
}
export interface LiveData {
  at: string; users: LiveUser[]; today: DayStats
  queue: { todo: number; recallLater: number; ai: number; late: number; oldestMin: number | null; lateList: { id: string; name: string; city: string; waitedMin: number }[] }
}
/** « 1 h 20 » / « 35 min ». */
export function durationLabel(min: number): string {
  if (min < 60) return `${min} min`
  const h = Math.floor(min / 60), m = min % 60
  return m ? `${h} h ${String(m).padStart(2, '0')}` : `${h} h`
}

export interface UpsellCard {
  id: string; ref: string | null; status: string; name: string; phone: string; city: string; createdAt: string; currency: string; image: string | null
  product: string; quantity: number; total: number
  offer: { id: string; title: string; extraQty: number; extra: number; normal: number; newTotal: number; note: string | null }
}
/** The WhatsApp message a person may send from her own phone to propose the offer. */
export function upsellWaText(name: string, shop: string, u: UpsellCard): string {
  const who = name ? ` ${name.split(' ')[0]}` : ''
  const from = shop ? ` mn ${shop}` : ''
  return `Salam${who}, m3ak l'équipe${from}. 3ndna 3ard khass lik: zid ${u.offer.extraQty} mn ${u.product} b ${u.offer.extra} DH ghir (blast ${u.offer.normal} DH). L'total ywli ${u.offer.newTotal} DH. Wach nzidoh lik?`
}

// ─── Accounts given by the merchant (founder, 30 Dec 2026) ─────────────────────────────────────────────────────────

/** Letters and digits that can't be misread when typed from a message (no 0/o, 1/l/i). */
const PASSWORD_CHARS = 'abcdefghjkmnpqrstuvwxyz23456789'
/** A password the merchant can give as is: 8 easy characters, « k7m2-q9fa ». */
export function newPassword(rand: (n: number) => number = (n) => crypto.getRandomValues(new Uint32Array(1))[0]! % n): string {
  let s = ''
  for (let i = 0; i < 8; i++) s += PASSWORD_CHARS[rand(PASSWORD_CHARS.length)]
  return `${s.slice(0, 4)}-${s.slice(4)}`
}
/** The message with her login: the app link, her number and her password (French, sent by the merchant). */
export function credentialsText(name: string, shop: string, link: string, phone: string, password: string): string {
  const first = name.split(' ')[0] || name
  return `Bonjour ${first},\nVoici votre accès à l’app Confirmation${shop ? ` de ${shop}` : ''} :\n${link}\nIdentifiant : ${phone}\nMot de passe : ${password}\nOuvrez le lien, connectez-vous, puis installez l’app sur votre téléphone.`
}
