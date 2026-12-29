// Founder console → Sellio API (/api/admin/*). Founder account only: anyone else gets 403.
import { authFetch } from './api-fetch'
import { API_BASE } from './auth-client'
import type { DomainApi, DomainView } from './store-domain'

export class AdminError extends Error {
  constructor(public status: number, message: string) { super(message) }
}

/** Fired when the API refuses the founder console (401 / 403): the layout checks the account again. */
export const ADMIN_ACCESS_LOST_EVENT = 'sellio:admin-access-lost'

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await authFetch(`${API_BASE}/api/admin${path}`, {
    ...init,
    // Fastify rejects an empty body sent as JSON → only set the type when there is a body.
    headers: init?.body ? { 'Content-Type': 'application/json' } : {},
  })
  const body = await res.json().catch(() => ({}))
  // Signed out, or signed in with another account (e.g. a merchant test account in another tab): the console
  // stops showing a page whose buttons would all fail, and says which account is open (app/admin/layout.tsx).
  if ((res.status === 401 || res.status === 403) && typeof window !== 'undefined') window.dispatchEvent(new Event(ADMIN_ACCESS_LOST_EVENT))
  if (!res.ok) throw new AdminError(res.status, body?.error || body?.message || `Erreur ${res.status}`)
  return body as T
}

// ─── types (mirror apps/api/src/modules/admin) ───────────────────────────────
export interface Funnel {
  received: number; confirmed: number; cancelled: number; shipped: number; delivered: number; returned: number; pending: number
  confirmationRate: number | null; deliveryRate: number | null; successRate: number | null; gmv: number
}
export interface MessageCosts { total: number; paid: number; free: number; costMad: number; byPurpose: Record<string, { count: number; costMad: number }> }
export interface Pnl {
  revenue: number; cashIn: number
  costs: { whatsapp: number; ads: number; infra: number; tools: number; other: number; total: number }
  profit: number; marginPct: number | null
  perDelivered: { revenue: number; whatsapp: number; allCosts: number; profit: number } | null
  cac: number | null
}
export interface Overview {
  period: { days: number; from: string; to: string }
  usdMad: number; waProvider: string
  merchants: { total: number; newInPeriod: number; active: number; paying: number; newPaying: number }
  funnel: Funnel
  reminder: { reminded: number; confirmedAfter: number; rate: number | null }
  messages: MessageCosts & { perOrder: number | null }
  pnl: Pnl
  series: { day: string; received: number; delivered: number; revenue: number; msgCost: number }[]
  retention?: Retention
  unit?: UnitEconomics
  waCostPerMessageMad?: number
}
export interface Retention { previousPayers: number; kept: number; keptRate: number | null; monthlyChurn: number | null; payersNow: number }
export interface UnitEconomics {
  assumptions: { price: number; taxRate: number; aiMadPerOrder: number; minMargin: number; targetProfit: number; fallbackLifetimeMonths: number }
  perDelivered: { whatsapp: number; ai: number; tax: number; variable: number; margin: number; marginPct: number } | null
  monthly: { delivered: number; fixedCosts: number; ads: number; breakEvenDelivered: number | null; targetDelivered: number | null; targetProfit: number }
  merchant: { payers: number; marginPerMonth: number | null; lifetimeMonths: number | null; lifetimeMeasured: boolean; ltv: number | null; cac: number | null; ltvToCac: number | null }
  floorPrice: number | null
}
export interface Step { key: string; label: string; done: boolean }
export interface MerchantLine {
  id: string; name: string; createdAt: string | null; active: boolean; balance: number
  steps: Step[]; progress: number; funnel: Funnel
  revenue: number; cashIn: number; msgCostMad: number; messages: number; margin: number
  msgPerOrder: number | null; costPerDelivered: number | null; lastOrderAt: string | null; flags: string[]
  /** « Nouveau marchand »: activated, no delivered order yet, 14 days at most after the activation (API isNewMerchant). */
  newMerchant?: boolean; activatedAt?: string | null
  profile?: { ownerName: string | null; city: string | null; niche: string | null; source: string | null; volume: string | null }
}
export interface MerchantDetail {
  period: { days: number; from: string; to: string }
  merchant: MerchantLine; ownerPhone: string | null; messages: MessageCosts
  recentOrders: { id: string; external_id: string | null; status: string; created_at: string; total_price: number | null; delivery_provider: string | null; delivery_tracking_code: string | null; delivery_status: string | null }[]
  integrations: { provider: string; category: string; status: string; last_error: string | null; last_test_at: string | null }[]
  creditTx: { type: string | null; reason: string | null; amount: number; balance_after: number | null; created_at: string; order_id: string | null }[]
  /** Fields below come from a newer API: optional so an older API does not break the page. */
  account?: { plan: string | null; activatedAt: string | null; freeDeliveriesLeft: number | null }
  activation?: { id: string; status: 'pending' | 'approved' | 'rejected'; reason: string | null; created_at: string; decided_at: string | null } | null
  /** The Sellio store as the merchant set it up; null = sells from his own site. */
  store?: {
    slug: string; name: string; profile: string | null; site_type: string | null; theme: string | null; city: string | null
    whatsapp: string | null; logo_url: string | null; status: 'draft' | 'pending' | 'online' | 'suspended'
    shipping_fee: number | null; free_shipping_threshold: number | null; activated_at: string | null; created_at: string; updated_at: string | null
    activeProducts: number; draftProducts: number; categories: number; sizeGuides: number
  } | null
  /** Everything known about the merchant himself (login, signup answers). */
  profile?: {
    email: string | null; signupMethods: string[]; emailConfirmedAt: string | null; phoneVerifiedAt: string | null; lastSignInAt: string | null
    signupAt: string | null; hasSiteAnswer: boolean | null; siteChoice: 'sellio_store' | 'own_site' | null; stage: string
    ownerName: string | null; ownerAge: number | string | null; city: string | null; niche: string | null; monthlyVolume: string | null
    acquisitionSource: string | null; deliveryProvider: string | null; websiteUrl: string | null; domain: string | null; onboardingCompleted: boolean
  }
  /** Every step of the merchant, in product order, with its date when known. */
  journey?: { key: string; label: string; done: boolean; at: string | null; detail?: string }[]
  /** Last 50 WhatsApp messages, newest first (buyer phone masked). */
  waMessages?: { phone: string | null; direction: 'in' | 'out' | 'event'; type: string | null; text: string; created_at: string; order_id: string | null }[]
}
export type ExpenseCategory = 'ads' | 'infra' | 'tools' | 'other'
export interface Expense { id: number; spent_on: string; category: ExpenseCategory; label: string; amount_mad: number; created_at?: string }

export interface OpsItem { id: number; kind: 'daily_report' | 'lead' | 'alert' | 'test' | 'dev'; title: string; body: string | null; link: string | null; created_at: string }

export interface ScriptStats { code: string; ads: number; spend: number; impressions: number; video_3s: number; thruplay: number; conversations: number; hookRate: number | null; holdRate: number | null; costPerConversation: number | null; enough: boolean }
export interface MarketingOverview {
  connected: boolean; stats: ScriptStats[]
  notes: { id: number; code: string | null; note: string; created_at: string }[]
  scripts: { code: string; title: string; hook: string | null; created_at: string }[]
}

export interface DevProposal { id: number; title: string; category: string; what: string; benefit: string; effort: 'S' | 'M' | 'L'; risk: string | null; sources: string[]; status: 'new' | 'approved' | 'rejected' | 'done'; issue_url: string | null; created_at: string }

/** Plan Démarrage activation requests (listActivationRequests() of the API, with the store and the account). */
export interface ActivationRequest {
  id: string; tenant_id: string; store_id: string; status: 'pending' | 'approved' | 'rejected'
  reason: string | null; created_at: string; decided_at: string | null
  stores: { name: string; slug: string; status: string; whatsapp: string | null; city: string | null } | null
  tenants: { name: string | null; owner_phone: string | null; daily_orders_bucket?: string | null } | null
  /** Call-first access: the time the merchant picked on his waiting screen (pending list only). */
  call_moment?: 'matin' | 'apres_midi' | 'soir' | null
  /** Answered « 0 commande par jour » in the quiz: called last (the API sorts them at the end). */
  zero_orders?: boolean
}

/** Founder's call list (GET /admin/calls, apps/api/src/modules/leads/call-queue*.ts): hot leads first, with a call summary. */
export type CallPriority = 'hot' | 'warm' | 'normal' | 'zero'
export interface CallItem {
  key: string
  /** activation: an account waiting for the call (Activer / Refuser). quiz: passed the quiz, never created the account. */
  kind: 'activation' | 'quiz'
  requestId: string | null; sessionId: string | null; tenantId: string | null
  name: string; shopName: string | null; phone: string | null; phones: string[]
  ordersBucket: string | null; priority: CallPriority
  callMoment: 'matin' | 'apres_midi' | 'soir' | null
  waitingSince: string; signupAt: string | null; quizPassedAt: string | null
  /** quiz kind: hours left to create the account from the same phone (null = expired). */
  quizExpiresInHours: number | null
  quizVisits: number
  existingAccount: { id: string; name: string | null; createdAt: string | null; activated: boolean; onCallList: boolean } | null
  store: { name: string; slug: string } | null
  /** activation: the account's contact email (null for quiz leads). */
  email?: string | null
  zeroOrders: boolean
  /** activation: the plan already chosen, or null (quiz sign-up): « Activer » then asks which plan. Optional: older API. */
  planChoice?: { plan: string; status: string } | null
  /** activation: the merchant said in the quiz that he has his own site (Essentiel possible); null = unknown. */
  signupHasSite?: boolean | null
  /** highlights: the quiz answers in one short line for the card (optional: older API). */
  summary: { facts: { label: string; value: string }[]; talkingPoints: string[]; highlights?: string[] }
  summaryText: string
  /** What came of the founder's calls to this phone (null until docs/sql/2026-12-27-call-results.sql has run). */
  calls?: CallState | null
  /** What the merchant chose at the end of the sign-up: WhatsApp or a call, and when (null if he skipped it). */
  contact?: { channel: 'whatsapp' | 'appel'; at: string; chosenAt: string } | null
  /** The page he is on, from the newest result (API call-queue.ts callStage). Optional: older API. */
  stage?: CallStage
}
/** One page per status in the call list (founder's ask, 29 Dec 2026). */
export type CallStage = 'a_appeler' | 'planifie' | 'sans_reponse' | 'interesse' | 'ferme'
/** Call results (API modules/leads/call-queue.ts CALL_OUTCOMES): the founder's own notes, never sent to the merchant. */
export type CallOutcome = 'injoignable' | 'rappeler' | 'interesse' | 'parle_sans_suite' | 'whatsapp_envoye'
  | 'pas_interesse' | 'pas_serieux' | 'mauvais_numero' | 'retire' | 'planifie'
export interface CallResultRow { outcome: CallOutcome; at: string; callbackAt: string | null; note: string | null }
export interface CallState {
  history: CallResultRow[]; attempts: number; last: CallResultRow | null
  /** The newest real call (never « Appel planifié »). Optional: older API. */
  lastCall?: CallResultRow | null
  callbackAt: string | null; callbackDue: boolean; closed: boolean
}
export type ApprovePlan = 'essentiel' | 'site_pct' | 'site_flat' | 'later'

export interface CallQueue {
  items: CallItem[]
  counts: { total: number; hot: number; warm: number; quizOnly: number; hotQuizOnly: number; callbacksDue?: number; stages?: Record<CallStage, number> }
  marksReady: boolean
  /** false until docs/sql/2026-12-27-call-results.sql has run. Optional: older API. */
  resultsReady?: boolean
}
export type CallDismissReason = 'appele' | 'injoignable' | 'pas_interesse' | 'doublon' | 'autre'

/** Requests from the dashboard assistant (« Parler à l’équipe Sellio »), apps/api/src/modules/assistant. */
export interface MerchantTicket {
  id: string; tenant_id: string; kind: 'complaint' | 'human' | 'bug'; message: string; order_ref: string | null; page: string | null
  status: 'received' | 'done'; reply: string | null; created_at: string; done_at: string | null
  context: {
    page?: string | null; userAgent?: string | null; clientErrors?: string[]
    conversation?: Array<{ role: 'user' | 'assistant'; content: string; at?: string }>
    order?: { found: boolean; ref?: string; statusLabel?: string; blockedBecause?: string | null; action?: string | null; timeline?: Array<{ at: string; what: string }>; hint?: string } | null
    account?: Record<string, unknown> | null
  } | null
  tenants: { name: string | null; owner_name: string | null; owner_phone: string | null } | null
}

// ─── Qualification funnel (apps/api/src/modules/leads) ───────────────────────
export type LeadTier = 'tres_gros' | 'gros' | 'moyen' | 'petit'
export type LeadStage = 'premier_colis_livre' | 'livraison_connectee' | 'boutique_creee' | 'setup_fait' | 'setup_demande' | 'nouveau'
export interface Lead {
  id: string; tenantId: string; createdAt: string; reason: 'carrier_connected' | 'setup_requested'
  shopName: string | null; fullName: string | null; city: string | null; phone: string | null; waLink: string | null; email: string | null
  shopLink: string | null; ordersBucket: string; pains: string[]; painOther: string | null
  orderSource: string | null; website: string | null; carrierChoice: string | null; carrierOtherName: string | null
  utm: { source: string | null; medium: string | null; campaign: string | null; content: string | null; term: string | null }; fbclid: string | null
  setupRequest: { status: string; preferredMoment: string; createdAt: string } | null
  setupDoneAt: string | null; carrierConnected: boolean; duplicate: boolean
  score: number; tier: LeadTier; stage: LeadStage
}
export type FunnelGroup = 'none' | 'utm_campaign' | 'utm_content'
export interface QuizFunnelRow {
  key: string; visitors: number
  reached: Record<'q2' | 'q3' | 'q4' | 'q5' | 'q6', number>
  websiteSkipped: number; stoppedZero: number; stoppedNoCarrier: number; passed: number; accounts: number; leads: number
  pains: { passed: Record<string, number>; leads: Record<string, number> }
}
export interface QuizFunnel { days: number; group: FunnelGroup; rows: QuizFunnelRow[]; total: QuizFunnelRow | null; blockedReentries: number }

/** POST /admin/store-images/variants (sellio API image-variants.ts backfillVariants). */
export interface StoreImageVariantsResult { scanned: number; converted: number; created: number; failed: number; remaining: number; done: boolean }

/** GET /admin/stores/drafts (sellio API listDraftStores): a store not online yet. */
export interface DraftStore {
  storeId: string; tenantId: string; name: string; slug: string; createdAt: string; activeProducts: number
  accountActivated: boolean; waitingCall: boolean
  plan: { plan: 'essentiel' | 'site_pct' | 'site_flat'; status: string } | null
  carrierConnected: boolean
  /** Why it cannot be put online (Essentiel, Site forfait not paid), or null. */
  blocked: string | null
}

export const adminApi = {
  me: () => call<{ founder: boolean }>('/me'),
  activations: () => call<{ requests: ActivationRequest[] }>('/stores/activations?status=pending'),
  calls: () => call<CallQueue>('/calls'),
  callResult: (b: { phone: string; tenantId: string | null; sessionId: string | null; outcome: CallOutcome; callbackAt?: string | null; note?: string | null }) =>
    call<{ ok: true; calls: CallState; stage?: CallStage }>('/calls/result', { method: 'POST', body: JSON.stringify(b) }),
  dismissCall: (sessionId: string, reason: CallDismissReason) =>
    call<{ ok: true }>(`/calls/quiz/${encodeURIComponent(sessionId)}/dismiss`, { method: 'POST', body: JSON.stringify({ reason }) }),
  tickets: (status?: 'received' | 'done') => call<{ tickets: MerchantTicket[] }>(`/tickets${status ? `?status=${status}` : ''}`),
  closeTicket: (id: string, reply: string) => call<{ ok: true }>(`/tickets/${encodeURIComponent(id)}/done`, { method: 'POST', body: JSON.stringify({ reply }) }),
  /** plan: for an account with no plan yet (quiz sign-ups), the plan picked with the merchant during the call,
   *  or 'later' (the account opens and the merchant picks it on his dashboard's first screen). */
  approveActivation: (id: string, plan?: ApprovePlan) => call<{ ok: true }>(`/stores/activations/${encodeURIComponent(id)}/approve`,
    plan ? { method: 'POST', body: JSON.stringify({ plan }) } : { method: 'POST' }),
  /** The reason (3 characters at least, cut at 500) is shown to the merchant; the store goes back to draft. */
  rejectActivation: (id: string, reason: string) =>
    call<{ ok: true }>(`/stores/activations/${encodeURIComponent(id)}/reject`, { method: 'POST', body: JSON.stringify({ reason }) }),
  draftStores: () => call<{ stores: DraftStore[] }>('/stores/drafts').then((d) => d.stores),
  /** Store online (Site 0,5 % if the account has no plan, account opened): nothing debited, no message to the merchant. */
  activateDraftStore: (storeId: string) =>
    call<{ ok: true; already: boolean }>(`/stores/drafts/${encodeURIComponent(storeId)}/activate`, { method: 'POST' }),
  overview: (days: number) => call<Overview>(`/overview?days=${days}`),
  /** Personal one-time login link for this merchant (never a founder or team login): the founder sends it himself. */
  /** days: 7 for Sellio's own link, null while docs/sql/2026-12-27-login-links.sql has not run (Supabase's short link). */
  loginLink: (tenantId: string) => call<{ url: string; name: string; phone: string | null; activated: boolean; days?: number | null }>(`/merchants/${encodeURIComponent(tenantId)}/login-link`, { method: 'POST' }),
  merchants: (days: number) => call<{ period: Overview['period']; merchants: MerchantLine[] }>(`/merchants?days=${days}`),
  merchant: (id: string, days: number) => call<MerchantDetail>(`/merchants/${encodeURIComponent(id)}?days=${days}`),
  grantCredits: (id: string, amount: number) =>
    call<{ ok: true; newBalance: number }>(`/merchants/${encodeURIComponent(id)}/credits`, { method: 'POST', body: JSON.stringify({ amount }) }),
  expenses: (days = 365) => call<{ expenses: Expense[] }>(`/expenses?days=${days}`),
  addExpense: (e: Omit<Expense, 'id' | 'created_at'>) => call<{ expense: Expense }>('/expenses', { method: 'POST', body: JSON.stringify(e) }),
  deleteExpense: (id: number) => call<{ ok: true }>(`/expenses/${id}`, { method: 'DELETE' }),
  opsFeed: () => call<{ items: OpsItem[] }>('/ops/feed'),
  leads: () => call<{ leads: Lead[] }>('/leads').then((d) => d.leads),
  leadSetupDone: (id: string) => call<{ ok: true; setupDoneAt: string }>(`/leads/${encodeURIComponent(id)}/setup-done`, { method: 'POST' }),
  quizFunnel: (days: number, group: FunnelGroup) => call<QuizFunnel>(`/funnel?days=${days}&group=${group}`),
  reportNow: () => call<{ ok: true }>('/ops/report-now', { method: 'POST' }),
  pushKey: () => call<{ publicKey: string }>('/push/key'),
  pushSubscribe: (endpoint: string) => call<{ ok: true }>('/push/subscribe', { method: 'POST', body: JSON.stringify({ endpoint }) }),
  pushTest: () => call<{ ok: true }>('/push/test', { method: 'POST' }),
  marketing: () => call<MarketingOverview>('/marketing'),
  /** Store speed: WebP copies of older store images, at most `limit` per call (StoreImagesCard). */
  /** Custom domain of a merchant's store, assisted setup by the founder (same rules as Ma boutique → Paramètres). */
  storeDomain: (slug: string): DomainApi => {
    const base = `/stores/${encodeURIComponent(slug)}/domain`
    return {
      get: () => call<{ domain: DomainView }>(base).then((d) => d.domain),
      connect: (domain: string) => call<{ domain: DomainView }>(base, { method: 'POST', body: JSON.stringify({ domain }) }).then((d) => d.domain),
      check: () => call<{ domain: DomainView }>(`${base}/check`, { method: 'POST' }).then((d) => d.domain),
      remove: () => call<{ domain: DomainView }>(base, { method: 'DELETE' }).then((d) => d.domain),
    }
  },
  storeImageVariants: (limit = 100) => call<StoreImageVariantsResult>('/store-images/variants', { method: 'POST', body: JSON.stringify({ limit }) }),
  devProposals: () => call<{ proposals: DevProposal[] }>('/dev/proposals'),
  devScoutNow: () => call<{ started: boolean }>('/dev/scout-now', { method: 'POST' }),
  devDecide: (id: number, decision: 'approve' | 'reject') => call<{ ok: true; issueUrl?: string }>(`/dev/proposals/${id}`, { method: 'POST', body: JSON.stringify({ decision }) }),
  marketingNote: (code: string, note: string) => call<{ ok: true }>('/marketing/feedback', { method: 'POST', body: JSON.stringify({ code, note }) }),
  marketingScript: (b: { code: string; title: string; hook?: string }) => call<{ ok: true }>('/marketing/scripts', { method: 'POST', body: JSON.stringify(b) }),
}
