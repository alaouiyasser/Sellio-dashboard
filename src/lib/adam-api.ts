// Founder console → Adam (CEO agent), /api/admin/adam/*. Called DIRECTLY on the Railway API (not through the
// Vercel rewrite) so the streamed answer is never buffered or cut by a proxy. Auth: the founder's Supabase
// bearer token (authFetch). No admin secret ever reaches the browser.
import { authFetch } from './api-fetch'

/** Adam API origin: NEXT_PUBLIC_ADAM_API_URL, else the production Railway API. */
export const ADAM_API_BASE = (process.env.NEXT_PUBLIC_ADAM_API_URL || 'https://sellio-production-ccf6.up.railway.app').replace(/\/+$/, '')

export class AdamError extends Error {
  constructor(public status: number, public code: string | null, message: string) { super(message) }
}

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await authFetch(`${ADAM_API_BASE}/api/admin/adam${path}`, {
    ...init,
    credentials: 'omit',
    headers: init?.body ? { 'Content-Type': 'application/json' } : {},
  })
  const body = await res.json().catch(() => ({}))
  if (!res.ok) {
    const code = typeof body?.error === 'string' && body?.message ? body.error : null
    throw new AdamError(res.status, code, body?.message || body?.error || `Erreur ${res.status}`)
  }
  return body as T
}

// ─── types (mirror apps/api/src/modules/adam/chat) ───────────────────────────
export interface AdamThread { id: number; title: string | null; updated_at: string }
export interface AdamMessage { id: number; role: 'user' | 'assistant'; text: string; tools: string[]; created_at: string }
export type ProposalStatus = 'pending' | 'accepted' | 'rejected' | 'superseded'
export interface PlanPayload {
  goal: { title: string; metric: string | null; target: number | null; deadline: string | null; why: string }
  backwards_math: string
  hypotheses: string[]
  key_results: Array<{ metric_key: string; baseline: number | null; current: number | null; target: number; deadline: string | null }>
  tasks: Array<{ title: string; owner: string; due: string | null; recurrence: string; kr_index: number | null }>
}
export interface BriefPayload { new_content: string; reason: string }
export interface AdamProposal {
  id: number; thread_id: number | null; kind: 'plan' | 'brief_update'; payload: PlanPayload | BriefPayload
  base_brief_version: number | null; status: ProposalStatus; decision_note: string | null; created_at: string; decided_at: string | null
}
export interface AdamUsage { input_tokens: number; output_tokens: number; cache_creation_input_tokens: number; cache_read_input_tokens: number }

export const adamApi = {
  threads: () => call<{ threads: AdamThread[] }>('/threads'),
  createThread: (message: string) =>
    call<{ thread: AdamThread & { brief_version: number | null } }>('/threads', { method: 'POST', body: JSON.stringify({ message }) }),
  thread: (id: number) => call<{ thread: AdamThread; running: boolean }>(`/threads/${id}`),
  messages: (id: number) => call<{ messages: AdamMessage[] }>(`/threads/${id}/messages`),
  proposals: (f: { status?: ProposalStatus | 'all'; threadId?: number } = {}) => {
    const q = new URLSearchParams({ status: f.status ?? 'pending' })
    if (f.threadId !== undefined) q.set('thread_id', String(f.threadId))
    return call<{ proposals: AdamProposal[] }>(`/proposals?${q}`)
  },
  accept: (id: number) => call<{ ok: true; proposal: AdamProposal }>(`/proposals/${id}/accept`, { method: 'POST' }),
  reject: (id: number, note: string) =>
    call<{ ok: true; proposal: AdamProposal }>(`/proposals/${id}/reject`, { method: 'POST', body: JSON.stringify(note.trim() ? { note: note.trim() } : {}) }),
}

// ─── Streaming one turn (POST + ReadableStream, Server-Sent Events) ──────────
export type TurnEvent =
  | { event: 'text'; data: { delta: string } }
  | { event: 'tool_start'; data: { name: string } }
  | { event: 'tool_end'; data: { name: string; ok: boolean } }
  | { event: 'proposal'; data: { proposal: AdamProposal } }
  | { event: 'done'; data: { message_id: number; usage: AdamUsage } }
  | { event: 'error'; data: { message: string } }

/**
 * Sends one message and calls onEvent for each event. Resolves when the stream ends (normally after
 * `done` or `error`). Rejects with AdamError (409: a turn already runs) or a network error when the
 * stream breaks: the caller then reloads the thread (the turn keeps running on the server).
 */
export async function streamTurn(threadId: number, content: string, onEvent: (e: TurnEvent) => void, signal?: AbortSignal): Promise<void> {
  const res = await authFetch(`${ADAM_API_BASE}/api/admin/adam/threads/${threadId}/messages`, {
    method: 'POST',
    credentials: 'omit',
    headers: { 'Content-Type': 'application/json', Accept: 'text/event-stream' },
    body: JSON.stringify({ content }),
    signal,
  })
  if (!res.ok || !res.body) {
    const body = await res.json().catch(() => ({}))
    throw new AdamError(res.status, null, body?.message || body?.error || `Erreur ${res.status}`)
  }
  const reader = res.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  for (;;) {
    const { value, done } = await reader.read()
    if (done) break
    buffer += decoder.decode(value, { stream: true })
    let cut: number
    while ((cut = buffer.indexOf('\n\n')) >= 0) {
      const chunk = buffer.slice(0, cut)
      buffer = buffer.slice(cut + 2)
      if (chunk.startsWith(':')) continue // keep-alive ping
      const event = /^event: (.+)$/m.exec(chunk)?.[1]
      const data = /^data: (.+)$/m.exec(chunk)?.[1]
      if (!event || !data) continue
      try { onEvent({ event, data: JSON.parse(data) } as TurnEvent) } catch { /* malformed line: skip */ }
    }
  }
}
