// Dashboard gates of the qualification funnel (sellio/apps/api/src/routes/onboarding-gate.routes.ts).
import { authFetch } from './api-fetch'
import { API_BASE } from './auth-client'

export type Moment = 'matin' | 'apres_midi' | 'soir'
export interface Gate {
  /** Call-first access: Démarrage account the founder has not activated yet → only /en-attente opens. */
  needsActivation?: boolean
  /** The time picked on the waiting screen for the founder's call. */
  callRequest?: { preferredMoment: Moment; createdAt: string } | null
  /** Sellio's support WhatsApp (digits), for the waiting screen. */
  supportWhatsapp?: string | null
  needsPhone: boolean; needsEmail: boolean; needsCarrier: boolean
  setupRequest: { status: string; preferredMoment: Moment; createdAt: string } | null
  carrierChoice: string | null; carrierOtherName: string | null
}

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await authFetch(`${API_BASE}/api${path}`, { ...init, headers: { 'Content-Type': 'application/json', ...(init?.headers ?? {}) } })
  const d = await res.json().catch(() => ({}))
  if (!res.ok || d.success === false) throw Object.assign(new Error(String(d.error?.message ?? d.error ?? d.message ?? 'Réessayez dans un instant')), { status: res.status })
  return d as T
}

export const gateApi = {
  gate: () => call<{ gate: Gate }>('/onboarding/gate').then((d) => d.gate),
  saveProfile: (b: { phone?: string; email?: string }) =>
    call<{ gate: Gate }>('/onboarding/profile', { method: 'POST', body: JSON.stringify(b) }).then((d) => d.gate),
  setupRequest: (moment: Moment) =>
    call<{ gate: Gate; leadEventId: string | null; pains: string }>('/onboarding/setup-request', { method: 'POST', body: JSON.stringify({ moment }) }),
  /** Waiting screen: when the founder should call (changeable). */
  callRequest: (moment: Moment) =>
    call<{ gate: Gate }>('/onboarding/call-request', { method: 'POST', body: JSON.stringify({ moment }) }).then((d) => d.gate),
  /** Demo order sent to the merchant's own WhatsApp (3 per day at most). */
  testOrder: () =>
    call<{ orderId: string; externalId: string; phone: string }>('/onboarding/test-order', { method: 'POST', body: '{}' }),
}

export const GATE_OK_KEY = 'sellio_gate_ok'
