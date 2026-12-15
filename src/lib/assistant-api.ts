// Dashboard assistant « Aide » → Sellio API /api/assistant/* (sellio/apps/api/src/routes/assistant.routes.ts).
import { authFetch } from './api-fetch'
import { API_BASE } from './auth-client'
import type { TicketKind } from './assistant'
import { tx } from './i18n'

export class AssistantApiError extends Error {
  constructor(public status: number, public code: string, message: string) { super(message) }
}

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response
  try {
    res = await authFetch(`${API_BASE}/api/assistant${path}`, { ...init, headers: init?.body ? { 'Content-Type': 'application/json' } : {} })
  } catch {
    throw new AssistantApiError(0, 'network', tx('Connexion impossible. Vérifiez votre internet et réessayez.'))
  }
  const d = await res.json().catch(() => ({}))
  if (!res.ok || d.success === false) {
    const msg = typeof d.error === 'string' ? d.error : d.error?.message
    throw new AssistantApiError(res.status, String(d.code ?? d.error?.code ?? 'error'), msg || tx('Réessayez dans un instant.'))
  }
  return d as T
}

export interface ChatMessage { role: 'user' | 'assistant'; content: string; at?: string }
export interface Ticket {
  id: string; kind: TicketKind; message: string; order_ref: string | null
  status: 'received' | 'done'; reply: string | null; created_at: string; done_at: string | null
}

export const assistantApi = {
  chat: (message: string, page: string, conversationId: string | null) =>
    call<{ conversationId: string; reply: string; remaining: number }>('/chat', { method: 'POST', body: JSON.stringify({ message, page, conversationId }) }),
  conversation: (id: string) => call<{ messages: ChatMessage[] }>(`/conversations/${encodeURIComponent(id)}`),
  tickets: () => call<{ tickets: Ticket[] }>('/tickets'),
  sendTicket: (t: { kind: TicketKind; message: string; orderRef?: string | null; page: string; conversationId: string | null; clientErrors: string[] }) =>
    call<{ ticket: Ticket }>('/tickets', { method: 'POST', body: JSON.stringify(t) }),
}
