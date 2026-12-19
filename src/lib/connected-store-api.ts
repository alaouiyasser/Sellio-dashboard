// « Ma boutique » (Essentiel) API: /api/connected-store (sellio/apps/api/src/routes/connected-store.routes.ts).
// Read-only. Types and rules: lib/connected-store.ts.
import { tx } from './i18n'
import { authFetch } from './api-fetch'
import { API_BASE } from './auth-client'
import type { LiveStore, Overview, Platform } from './connected-store'

export class ConnectedStoreApiError extends Error {
  constructor(public status: number, message: string) { super(message) }
}

async function call<T>(path: string): Promise<T> {
  const res = await authFetch(`${API_BASE}/api/connected-store${path}`, { credentials: 'include' })
  const data = await res.json().catch(() => ({})) as { success?: boolean; error?: string }
  if (res.status === 429) throw new ConnectedStoreApiError(429, tx('Trop de demandes : réessayez dans une minute'))
  if (!res.ok || data?.success === false) throw new ConnectedStoreApiError(res.status, (typeof data?.error === 'string' && data.error) || tx('Erreur ({0})', [res.status]))
  return data as unknown as T
}

export const connectedStoreApi = {
  overview: () => call<Overview & { success: true }>(''),
  live: (platform: Platform, refresh = false) =>
    call<{ live: LiveStore }>(`/${platform}/live${refresh ? '?refresh=1' : ''}`).then((d) => d.live),
}
