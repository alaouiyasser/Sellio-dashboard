// Calls of the phone confirmation app and of the merchant's « Équipe » page (API: routes/team.routes.ts).
import { authFetch } from './api-fetch'
import { API_BASE } from './auth-client'
import type { OrderImages } from './product-images'
import type { OrderDetail, QueueData, DoneCard, DayStats, PackCard, FollowCard, FollowOutcome, RoleKey, PermissionKey, TeamPushKind, ReturnCard, AfterConfirmData, LiveData, UpsellCard } from './confirm'

export class ApiError extends Error {
  constructor(public status: number, public code: string, message: string) { super(message) }
}

async function call<T>(path: string, init: RequestInit = {}, auth = true): Promise<T> {
  const headers = new Headers(init.headers)
  if (init.body && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json')
  const url = `${API_BASE}/api${path}`
  const res = auth ? await authFetch(url, { ...init, headers }) : await fetch(url, { credentials: 'include', ...init, headers })
  const data = await res.json().catch(() => ({}))
  if (!res.ok || data?.success === false) {
    const msg = typeof data?.error === 'string' ? data.error : (data?.error?.message ?? 'Erreur, réessayez.')
    const code = typeof data?.code === 'string' ? data.code : (data?.error?.code ?? 'ERROR')
    throw new ApiError(res.status, code, msg)
  }
  return (data?.data ?? data) as T
}
const post = <T>(path: string, body?: unknown, auth = true) => call<T>(path, { method: 'POST', body: JSON.stringify(body ?? {}) }, auth)

export type Session = { access_token: string; refresh_token: string }

export const confirmApi = {
  queue: () => call<QueueData>('/confirm/queue'),
  today: () => call<{ today: DayStats; done: DoneCard[] }>('/confirm/today'),
  order: (id: string) => call<OrderDetail>(`/confirm/orders/${id}`),
  claim: (id: string) => post<{ claimedUntil: string }>(`/confirm/orders/${id}/claim`),
  release: (id: string) => post<null>(`/confirm/orders/${id}/release`),
  // keepalive: the decision still leaves when the app is closed during the 5 s of « Défaire ».
  decide: (id: string, body: unknown, keepalive = false) => call<{ status: string }>(`/confirm/orders/${id}/decide`, { method: 'POST', body: JSON.stringify(body), keepalive }),
  edit: (id: string, body: { name?: string; address?: string; city?: string }) => post<OrderDetail>(`/confirm/orders/${id}/edit`, body),
  afterConfirm: (id: string) => call<AfterConfirmData>(`/confirm/orders/${id}/after-confirm`),
  live: () => call<LiveData>('/confirm/live'),
  upsell: () => call<{ offers: number; orders: UpsellCard[] }>('/confirm/upsell'),
  upsellResult: (id: string, accepted: boolean) => post<{ accepted: boolean; total: number; extraQty?: number }>(`/confirm/orders/${id}/upsell`, { accepted }),
  ship: (id: string) => post<{ provider: string; trackingCode: string | null; codePending: boolean }>(`/confirm/orders/${id}/ship`),
  pack: () => call<{ orders: PackCard[]; packedToday?: number | null }>('/confirm/pack'),
  packScan: (code: string) => post<{ already: boolean; order: PackCard }>('/confirm/pack/scan', { code }),
  packed: (id: string) => post<{ ok: boolean }>(`/confirm/orders/${id}/packed`),
  unpack: (id: string) => post<{ ok: boolean }>(`/confirm/orders/${id}/unpack`),
  returns: () => call<{ ready: boolean; count: number; late: number; lateDays: number; orders: ReturnCard[] }>('/confirm/returns'),
  returnReceived: (id: string) => post<{ id: string; restored: number; unchanged: boolean }>(`/confirm/orders/${id}/return-received`),
  returnScan: (code: string) => post<{ already: boolean; order: { id: string; customerName: string | null; ref: string | null }; restored: number }>('/confirm/returns/scan', { code }),
  follow: () => call<{ orders: FollowCard[] }>('/confirm/follow'),
  images: (orderIds: string[]) => post<{ orders: Record<string, OrderImages> }>('/confirm/images', { orderIds }),
  followCall: (id: string, outcome: FollowOutcome, note?: string) => post<{ ok: boolean }>(`/confirm/orders/${id}/follow`, { outcome, note }),
  // keepalive: a minute of app time still counts when the app goes to the background.
  heartbeat: () => call<{ ok: boolean }>('/confirm/heartbeat', { method: 'POST', body: '{}', keepalive: true }),
  pushKey: async () => (await call<{ publicKey: string }>('/confirm/push/key')).publicKey,
  pushSubscribe: (subscription: unknown, lang: string) => post<null>('/confirm/push/subscribe', { subscription, lang }),
  pushKinds: (endpoint: string) => post<{ kinds: TeamPushKind[] | null; offered: TeamPushKind[] }>('/confirm/push/kinds/read', { endpoint }),
  savePushKinds: (endpoint: string, kinds: TeamPushKind[] | null) => post<{ saved: boolean }>('/confirm/push/kinds', { endpoint, kinds }),
  pushUnsubscribe: (endpoint: string) => post<null>('/confirm/push/unsubscribe', { endpoint }),
  // Public (no session yet).
  login: (phone: string, password: string) => post<Session>('/team/login', { phone, password }, false),
  inviteInfo: (token: string) => call<{ name: string; shop: string; phone: string }>(`/team/invite/${encodeURIComponent(token)}`, {}, false),
  acceptInvite: (token: string, password: string) => post<Session>('/team/invite/accept', { token, password }, false),
}

export type MemberStatus = 'invited' | 'active' | 'suspended' | 'disabled'
export interface Member {
  id: string; user_id: string | null; display_name: string; phone: string; status: MemberStatus; can_ship: boolean
  role?: RoleKey; permissions?: PermissionKey[]; order_share?: number | null
  seat_free: boolean; seat_id?: string | null; paid_until: string | null; invite_expires_at: string | null; last_seen_at: string | null
  activated_at: string | null; disabled_at: string | null; created_at: string
}
/** A paid place (bought in Facturation): its last paid day (inclusive) and who holds it. */
export interface PaidSeat { id: string; paid_until: string; active: boolean; member: { id: string; name: string } | null }
/** A transfer declared with places in it, not checked yet by Sellio. */
export interface PendingSeats { id: string; newSeats: number; renewSeats: number; months: number; amountDh: number; requestedAt: string }
export interface TeamOverview {
  members: Member[]
  pricing: { freeSeats: number; seatPriceDh: number; billed: boolean }
  seats: { freeUsed: number; freeLeft: number | null; paid: PaidSeat[]; openPaid: number; canAdd: boolean; pending: PendingSeats[] }
}
export interface PersonStats { calls: number; confirmed: number; canceled: number; unreachable: number; postponed: number; confirmRate: number | null; delivered: number; returned: number; deliveryRate: number | null }

/** Équipe → Performance (API performance.ts). Times in ms; app time in minutes. */
export interface PerfMetrics {
  calls: number; confirmed: number; canceled: number; unreachable: number; postponed: number
  confirmRate: number | null; cancelRate: number | null; unreachableRate: number | null
  delivered: number; returned: number; deliveryRate: number | null
  ordersCalled: number; waitMedianMs: number | null; waitAvgMs: number | null
  appMinutes: number; firstAt: string | null; lastAt: string | null; breaks: number; breakMinutes: number; daysWorked: number
  callsPerHour: number | null
  callMeasured: number; callTotalMs: number; callAvgMs: number | null; callMedianMs: number | null
  packed: number; packAvgMs: number | null; returnsScanned: number
  followCalls: number; followReached: number; followDelivered: number; followReturned: number
}
export interface PerfPerson {
  key: string; memberId: string | null; name: string; role: RoleKey | 'owner'; status: string; permissions: PermissionKey[]
  share: number | null; lastSeenAt: string | null
}
export interface TeamPerformance { period: { from: string; to: string }; team: PerfMetrics; users: Array<PerfPerson & { metrics: PerfMetrics }> }
export interface PersonPerformance {
  period: { from: string; to: string }; person: PerfPerson; metrics: PerfMetrics
  daily: Array<PerfMetrics & { day: string }>
  recent: Array<{ orderId: string; outcome: string; at: string; callMs: number | null; status: string | null }>
}
export type MemberInput = { name?: string; phone?: string; role?: RoleKey; permissions?: PermissionKey[]; share?: number | null }
const qs = (from: string, to: string) => `from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`

export const teamApi = {
  overview: () => call<TeamOverview>('/team'),
  // With a password the login exists at once (founder, 30 Dec 2026); without, an invite link (token).
  add: (body: MemberInput & { name: string; phone: string; password?: string }) => post<{ member: Member; token: string; password?: string }>('/team/members', body),
  setPassword: (id: string, password: string) => post<{ member: Member; password: string }>(`/team/members/${id}/password`, { password }),
  performance: (from: string, to: string) => call<TeamPerformance>(`/team/performance?${qs(from, to)}`),
  person: (key: string, from: string, to: string) => call<PersonPerformance>(`/team/performance/${encodeURIComponent(key)}?${qs(from, to)}`),
  update: (id: string, body: MemberInput & { canShip?: boolean }) => call<Member>(`/team/members/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
  reinvite: (id: string) => post<{ member: Member; token: string }>(`/team/members/${id}/invite`),
  resetPassword: (id: string) => post<{ member: Member; token: string }>(`/team/members/${id}/password`),
  reactivate: (id: string) => post<Member>(`/team/members/${id}/reactivate`),
  remove: (id: string) => call<{ seatKept: boolean }>(`/team/members/${id}`, { method: 'DELETE' }),
  stats: (from: string, to: string) => call<Record<string, PersonStats>>(`/team/stats?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`),
}

/** The invite link the merchant sends: the token stays in the fragment (never sent to a server or kept in logs). */
export const inviteLink = (token: string, origin = typeof window !== 'undefined' ? window.location.origin : 'https://app.sellioagency.com') =>
  `${origin}/confirm/invite#${token}`
