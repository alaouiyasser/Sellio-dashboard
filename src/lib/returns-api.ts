// Returns space API: /api/returns (sellio/apps/api/src/routes/returns.routes.ts). Types and rules: lib/returns.ts.
import { tx } from './i18n'
import { authFetch } from './api-fetch'
import { API_BASE } from './auth-client'
import type { CloseResult, ReturnState, ReturnsPage, ScanResult } from './returns'

export class ReturnsApiError extends Error {
  constructor(public status: number, message: string) { super(message) }
}

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await authFetch(`${API_BASE}/api/returns${path}`, {
    credentials: 'include', ...init,
    headers: init?.body == null ? init?.headers : { 'Content-Type': 'application/json', ...init.headers },
  })
  const data = await res.json().catch(() => ({})) as { success?: boolean; error?: string }
  if (res.status === 429) throw new ReturnsApiError(429, tx('Trop de demandes : réessayez dans une minute'))
  if (!res.ok || data?.success === false) throw new ReturnsApiError(res.status, (typeof data?.error === 'string' && data.error) || tx('Erreur ({0})', [res.status]))
  return data as unknown as T
}

export const returnsApi = {
  list: (q: { state?: ReturnState | 'all'; carrier?: string; q?: string } = {}) => {
    const p = new URLSearchParams()
    if (q.state) p.set('state', q.state)
    if (q.carrier) p.set('carrier', q.carrier)
    if (q.q?.trim()) p.set('q', q.q.trim())
    const s = p.toString()
    return call<ReturnsPage>(s ? `?${s}` : '')
  },
  received: (id: string) => call<CloseResult>(`/${encodeURIComponent(id)}/received`, { method: 'POST' }),
  lost: (id: string, note: string | null) => call<CloseResult>(`/${encodeURIComponent(id)}/lost`, { method: 'POST', body: JSON.stringify({ note }) }),
  scan: (code: string) => call<ScanResult>('/scan', { method: 'POST', body: JSON.stringify({ code }) }),
}
