// Encaissements API: /api/cod-cash (sellio/apps/api/src/routes/cod-cash.routes.ts). Types and rules: lib/cash.ts.
import { tx } from './i18n'
import { authFetch } from './api-fetch'
import { API_BASE } from './auth-client'
import type { CancelResult, CashPage, CashState, LateDaysResult, MatchResult, OpeningResult, RecordResult } from './cash'

export class CashApiError extends Error {
  constructor(public status: number, message: string) { super(message) }
}

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await authFetch(`${API_BASE}/api/cod-cash${path}`, {
    credentials: 'include', ...init,
    headers: init?.body == null ? init?.headers : { 'Content-Type': 'application/json', ...init.headers },
  })
  const data = await res.json().catch(() => ({})) as { success?: boolean; error?: string }
  if (res.status === 429) throw new CashApiError(429, tx('Trop de demandes : réessayez dans une minute'))
  if (!res.ok || data?.success === false) throw new CashApiError(res.status, (typeof data?.error === 'string' && data.error) || tx('Erreur ({0})', [res.status]))
  return data as unknown as T
}

const post = <T>(path: string, body: unknown) => call<T>(path, { method: 'POST', body: JSON.stringify(body) })

export const cashApi = {
  list: (q: { state?: CashState; carrier?: string; q?: string } = {}) => {
    const p = new URLSearchParams()
    if (q.state) p.set('state', q.state)
    if (q.carrier) p.set('carrier', q.carrier)
    if (q.q?.trim()) p.set('q', q.q.trim())
    const s = p.toString()
    return call<CashPage>(s ? `?${s}` : '')
  },
  match: (carrier: string, codes: string) => post<MatchResult>('/match', { carrier, codes }),
  record: (b: { id: string; carrier: string; receivedOn: string; amount: number; reference: string | null; note: string | null; orders: string[] }) =>
    post<RecordResult>('/settlements', b),
  opening: (carrier: string, before: string) => post<OpeningResult>('/opening', { carrier, before }),
  lateDays: (carrier: string, days: number) => call<LateDaysResult>(`/carriers/${encodeURIComponent(carrier)}/late-days`, { method: 'PUT', body: JSON.stringify({ days }) }),
  cancel: (id: string) => call<CancelResult>(`/settlements/${encodeURIComponent(id)}/cancel`, { method: 'POST' }),
}
