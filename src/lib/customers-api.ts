// « Analyse clients » (/clients, /clients/[key]) and « Agent IA » (/agent-ia) API calls. Types: lib/customers.ts.
import { authFetch } from './api-fetch'
import { API_BASE } from './auth-client'
import type { AgentStats, CustomerFeedback, CustomerOrder, CustomerRow, CustomerTotals } from './customers'

async function get<T>(path: string): Promise<T> {
  const res = await authFetch(`${API_BASE}${path}`, { credentials: 'include' })
  const data = await res.json().catch(() => ({} as Record<string, unknown>))
  if (!res.ok || data?.success === false) {
    const e = data?.error as { message?: string } | string | undefined
    throw new Error((typeof e === 'string' ? e : e?.message) || `Erreur (${res.status})`)
  }
  return data as T
}

export const fetchCustomers = () => get<{ customers: CustomerRow[]; totals: CustomerTotals }>('/api/customers')
export const fetchCustomer = (key: string) =>
  get<{ customer: CustomerRow | null; orders: CustomerOrder[]; feedback: CustomerFeedback[] }>(`/api/customers/${encodeURIComponent(key)}`)
export const fetchAgentStats = (query: string) => get<AgentStats>(`/api/ai-agent/stats?${query}`)
