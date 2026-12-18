// Archive / delete orders API: /api/order-actions (sellio/apps/api/src/routes/order-archive.routes.ts).
// Rules and list helpers: lib/order-archive.ts.
import { tx } from './i18n'
import { authFetch } from './api-fetch'
import { API_BASE } from './auth-client'
import type { DeleteRefusal } from './order-archive'

export class OrderActionError extends Error {
  constructor(public status: number, public code: string | null, message: string) { super(message) }
}

async function call<T>(path: string, ids: readonly string[]): Promise<T> {
  let res: Response
  try {
    res = await authFetch(`${API_BASE}/api/order-actions/${path}`, {
      method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ids }),
    })
  } catch {
    throw new OrderActionError(0, 'NETWORK', tx('Erreur réseau'))
  }
  const json = await res.json().catch(() => ({})) as { success?: boolean; data?: T; error?: string | { code?: string; message?: string } }
  if (res.status === 429) throw new OrderActionError(429, 'RATE_LIMIT', tx('Trop de demandes : réessayez dans une minute'))
  if (!res.ok || json?.success === false || json?.data === undefined) {
    const e = json?.error
    const code = typeof e === 'object' && e ? e.code ?? null : null
    // Before the SQL runs the API answers 503 NOT_READY: the dashboard shows its own (translated) wording.
    if (code === 'NOT_READY' || res.status === 503) {
      throw new OrderActionError(res.status, 'NOT_READY', tx('L’archivage et la suppression des commandes ne sont pas encore disponibles. Réessayez dans quelques minutes.'))
    }
    const msg = typeof e === 'string' ? e : e?.message
    throw new OrderActionError(res.status, code, msg ? tx(msg) : tx('Erreur ({0})', [res.status]))
  }
  return json.data
}

export interface DeleteResult { deleted: string[]; refused: { id: string; reason: DeleteRefusal; message: string }[] }

export const orderActions = {
  archive: (ids: readonly string[]) => call<{ changed: string[] }>('archive', ids),
  unarchive: (ids: readonly string[]) => call<{ changed: string[] }>('unarchive', ids),
  remove: (ids: readonly string[]) => call<DeleteResult>('delete', ids),
  restore: (ids: readonly string[]) => call<{ restored: string[] }>('restore', ids),
}
