// « Démarrer avec Sellio »: GET /api/onboarding/checklist (sellio/apps/api/src/routes/onboarding-gate.routes.ts).
import { authFetch } from './api-fetch'
import { API_BASE } from './auth-client'
import type { Checklist } from './checklist'

export async function fetchChecklist(signal?: AbortSignal): Promise<Checklist> {
  const res = await authFetch(`${API_BASE}/api/onboarding/checklist`, { credentials: 'include', signal })
  const d = await res.json().catch(() => ({}))
  if (!res.ok || d.success === false || !d.checklist) throw new Error(String(d.error ?? 'Réessayez dans un instant'))
  return d.checklist as Checklist
}
