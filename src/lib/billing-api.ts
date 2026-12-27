// Typed client for the modular billing routes of the Sellio API (technical spec « Dashboard » → lib/billing-api.ts).
// Every call carries the merchant's token (authFetch); the tenant comes from it, never from the URL alone.
import { authFetch } from './api-fetch'
import { API_BASE } from './auth-client'
import type { AiModeValue, BankAccount, BillingState, LedgerRow, ManualAction, Plan, Prices, Subscription, WalletKind } from './billing'

export class BillingApiError extends Error {
  constructor(readonly status: number, readonly code: string, message: string) { super(message) }
}

async function call<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await authFetch(`${API_BASE}${path}`, {
    ...init,
    headers: { ...(init.body ? { 'Content-Type': 'application/json' } : {}), ...(init.headers ?? {}) },
  })
  const j = (await res.json().catch(() => ({}))) as any
  if (!res.ok || j?.success === false) {
    throw new BillingApiError(res.status, String(j?.error?.code ?? res.status), String(j?.error?.message ?? `Erreur ${res.status}`))
  }
  return (j?.data ?? j) as T
}

// One state per page view, shared by the shell, the banner and the page (the API caches 30–60 s too).
let statePromise: Promise<BillingState> | null = null
let stateAt = 0
let pricesPromise: Promise<Prices> | null = null

export const billingApi = {
  /** legacy → today's pages; modular → the new ones. A failure is not cached. */
  state(fresh = false): Promise<BillingState> {
    if (fresh || !statePromise || Date.now() - stateAt > 15_000) {
      stateAt = Date.now()
      statePromise = call<BillingState>('/api/billing/state').catch((e) => { statePromise = null; throw e })
    }
    return statePromise
  },
  prices(): Promise<Prices> {
    pricesPromise ??= call<Prices>('/api/billing/prices').catch((e) => { pricesPromise = null; throw e })
    return pricesPromise
  },
  /** Sellio's bank accounts for a transfer ([] while the founder has set none). */
  bankAccounts: () => call<{ accounts: BankAccount[] }>('/api/billing/bank-accounts').then((r) => r.accounts ?? []),
  ledger: (o: { kind?: WalletKind | ''; cursor?: string | null; limit?: number } = {}) => {
    const q = new URLSearchParams()
    if (o.kind) q.set('kind', o.kind)
    if (o.cursor) q.set('cursor', o.cursor)
    if (o.limit) q.set('limit', String(o.limit))
    return call<{ rows: LedgerRow[]; nextCursor: string | null }>(`/api/billing/ledger?${q}`)
  },
  recharge: (kind: WalletKind, amountDh: number, transferRef: string) =>
    call<{ id: string; status: string; units: number | null }>('/api/billing/recharges', {
      method: 'POST', body: JSON.stringify({ kind, amount_dh: amountDh, transfer_ref: transferRef.trim() }),
    }).finally(() => { statePromise = null }),
  /** The cart: everything paid by ONE bank transfer, declared once with its reference. */
  transfer: (body: { transfer_ref: string; lines: Array<{ kind: WalletKind; amount_dh: number }>; plan_months: number; team?: { new_seats: number; renew_seats: string[]; months: number } }) =>
    call<{ id: string; status: string; total_dh: number | string }>('/api/billing/transfers', { method: 'POST', body: JSON.stringify(body) })
      .finally(() => { statePromise = null }),
  choosePlan: (plan: Plan, confirm?: string | null) =>
    call<{ action: string; from?: string | null; pay?: boolean }>('/api/billing/subscription', { method: 'POST', body: JSON.stringify({ plan, ...(confirm && { confirm }) }) })
      .finally(() => { statePromise = null }),
  /** « Annuler ma demande »: a choice not activated yet, a planned switch or an Essentiel → Site request. */
  cancelPendingPlan: () =>
    call<{ action: 'choice_canceled' | 'switch_cleared'; plan: Plan }>('/api/billing/subscription/pending/cancel', { method: 'POST' })
      .finally(() => { statePromise = null }),
  declarePayment: (paymentRef: string) =>
    call<Subscription>('/api/billing/subscription', { method: 'POST', body: JSON.stringify({ payment_ref: paymentRef.trim() }) })
      .finally(() => { statePromise = null }),
  aiMode: () => call<AiModeValue>('/api/billing/ai-mode'),
  setAiMode: (v: AiModeValue) => call<AiModeValue>('/api/billing/ai-mode', { method: 'PUT', body: JSON.stringify(v) }),
  manualConfirm: (tenantId: string, orderId: string, action: ManualAction, recallAt: string | null, note: string | null) =>
    call<{ status: string; orderId: string; callAttempts?: number }>(`/api/orders/${tenantId}/${orderId}/manual-confirm`, {
      method: 'POST', body: JSON.stringify({ action, recallAt, note }),
    }).finally(() => { statePromise = null }),
  trackingShare: (tenantId: string, orderId: string) =>
    call<{ link: string; text: string; whatsappUrl: string | null; shipped: boolean }>(`/api/orders/${tenantId}/${orderId}/tracking-share`),
}
