// Founder console → modular billing routes of the Sellio API (/api/admin/billing/*, founder only).
// The answers are { success, data } or { success: false, error: { code, message } }.
import { authFetch } from './api-fetch'
import { API_BASE } from './auth-client'
import type { PayingState, PayingStatus } from './paying'
import type { BillingOverview, BillingQueue, SettingHistory, SettingRow, TenantBilling, WalletKind, WelcomeOffer } from './admin-billing'

/** Confirmatrice seats of one merchant (Sellio Confirm): global pricing, his override, his team. */
export interface TenantTeam {
  global: { freeSeats: number; seatPriceDh: number }
  override: { freeSeats: number | null; seatPriceDh: number | null }
  members: { id: string; name: string; status: string; seatFree: boolean; paidUntil: string | null; lastSeenAt: string | null }[]
  /** Paid places bought in Facturation (absent before the SQL). */
  seats?: Array<{ id: string; paidUntil: string; holder: string | null }>
}

export interface PlanChangeInfo { plan: string | null; status: string | null; changedAt: string | null; nextChangeAt: string | null }

export class AdminBillingError extends Error {
  constructor(readonly status: number, readonly code: string, message: string) { super(message) }
}

async function call<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await authFetch(`${API_BASE}/api/admin/billing${path}`, {
    ...init,
    headers: init.body ? { 'Content-Type': 'application/json' } : {},
  })
  const j = (await res.json().catch(() => ({}))) as any
  if (!res.ok || j?.success === false) {
    const e = j?.error
    throw new AdminBillingError(res.status, String(e?.code ?? res.status), String(typeof e === 'string' ? e : e?.message ?? j?.message ?? `Erreur ${res.status}`))
  }
  return (j?.data ?? j) as T
}
const post = <T>(path: string, body?: unknown) => call<T>(path, { method: 'POST', ...(body === undefined ? {} : { body: JSON.stringify(body) }) })
const id = (v: string) => encodeURIComponent(v)

export const adminBillingApi = {
  queue: () => call<BillingQueue>('/queue'),
  validateTransfer: (t: string) => post<{ tenantId: string; kinds: WalletKind[]; planMonths: number | null; already: boolean }>(`/transfers/${id(t)}/validate`),
  rejectTransfer: (t: string) => post<void>(`/transfers/${id(t)}/reject`),
  validateRecharge: (r: string) => post<{ balanceAfter?: number }>(`/recharges/${id(r)}/validate`),
  rejectRecharge: (r: string) => post<void>(`/recharges/${id(r)}/reject`),
  activate: (s: string, months: number) => post<{ tenantId: string; periodEnd: string | null }>(`/subscriptions/${id(s)}/activate`, { months }),
  rejectPayment: (s: string) => post<void>(`/subscriptions/${id(s)}/reject-payment`),
  /** A choice not activated yet that the merchant got wrong: cancelled, the merchant chooses again (notified). */
  cancelChoice: (s: string) => post<{ tenantId: string; plan: string }>(`/subscriptions/${id(s)}/cancel-choice`),
  approveUpgrade: (s: string, months: number) => post<{ tenantId: string; plan: string; periodEnd: string | null }>(`/subscriptions/${id(s)}/upgrade/approve`, { months }),
  rejectUpgrade: (s: string) => post<{ tenantId: string }>(`/subscriptions/${id(s)}/upgrade/reject`),
  adjust: (tenant: string, body: { kind: WalletKind; amount: number; note: string; idem: string }) => post<{ balanceAfter: number }>(`/wallets/${id(tenant)}/adjust`, body),
  tenant: (tenant: string) => call<TenantBilling>(`/tenants/${id(tenant)}`),
  /** One formula change per 7 days: when this merchant last changed, and lifting it once. */
  planChange: (tenant: string) => call<PlanChangeInfo>(`/tenants/${id(tenant)}/plan-change`),
  allowPlanChange: (tenant: string) => post<PlanChangeInfo>(`/tenants/${id(tenant)}/plan-change/allow`),
  /** « Payant »: one Purchase on Sellio's own Meta pixel, sent by the merchant's browser. */
  paying: (tenant: string) => call<PayingState>(`/tenants/${id(tenant)}/paying`),
  payingList: () => call<Array<{ tenantId: string; status: PayingStatus }>>('/paying'),
  markPaying: (tenant: string, amountDh?: number) => post<PayingState>(`/tenants/${id(tenant)}/paying`, { amountDh }),
  unmarkPaying: (tenant: string) => post<PayingState>(`/tenants/${id(tenant)}/paying/unmark`),
  retryPurchase: (tenant: string) => post<PayingState>(`/tenants/${id(tenant)}/paying/retry`),
  setTestAccount: (tenant: string, on: boolean) => post<PayingState>(`/tenants/${id(tenant)}/paying/test`, { on }),
  offers: () => call<WelcomeOffer[]>('/welcome-offers'),
  createOffer: (body: Record<string, unknown>) => post<WelcomeOffer>('/welcome-offers', body),
  updateOffer: (o: string, body: Record<string, unknown>) => call<WelcomeOffer>(`/welcome-offers/${id(o)}`, { method: 'PUT', body: JSON.stringify(body) }),
  grantOffer: (o: string, tenantId: string) => post<{ grantId: number }>(`/welcome-offers/${id(o)}/grant`, { tenantId }),
  overview: (from: string, to: string) => call<BillingOverview>(`/overview?from=${id(from)}&to=${id(to)}`),
  settings: () => call<{ settings: SettingRow[]; history: SettingHistory[] }>('/settings'),
  /** Confirmatrice seats of one merchant: global pricing, his override (null = global) and his team. */
  team: (tenant: string) => call<TenantTeam>(`/tenants/${id(tenant)}/team`),
  setTeam: (tenant: string, body: { freeSeats: number | null; seatPriceDh: number | null }) => call<{ freeSeats: number | null; seatPriceDh: number | null }>(`/tenants/${id(tenant)}/team`, { method: 'PUT', body: JSON.stringify(body) }),
  setSetting: (key: string, value: unknown, confirm?: string) => call<void>('/settings', { method: 'PUT', body: JSON.stringify({ key, value, ...(confirm ? { confirm } : {}) }) }),
}

/** The billing switch, read once per console visit; null when the billing tables are not there yet. */
let flag: Promise<boolean | null> | null = null
export function modularEnabled(fresh = false): Promise<boolean | null> {
  if (!flag || fresh) {
    flag = adminBillingApi.settings()
      .then((s) => s.settings.find((r) => r.key === 'modular_enabled')?.value === true)
      .catch(() => { flag = null; return null })
  }
  return flag
}
