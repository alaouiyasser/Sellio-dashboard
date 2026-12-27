// First-visit guide: GET / POST /api/onboarding/guide (sellio: modules/onboarding/guide.service.ts).
import { authFetch } from './api-fetch'
import { API_BASE } from './auth-client'
import type { GuideInfo, GuideStatus, GuideStepId } from './guide'

export async function fetchGuide(): Promise<GuideInfo> {
  const res = await authFetch(`${API_BASE}/api/onboarding/guide`)
  const d = await res.json().catch(() => ({}))
  if (!res.ok || d.success === false || !d.guide) throw new Error(String(d.error ?? res.status))
  return d.guide as GuideInfo
}

/** One save after the other, so « done » never lands before the step sent just before it. Never blocks the visit. */
let queue: Promise<unknown> = Promise.resolve()
export function saveGuide(status: GuideStatus, step: GuideStepId | null): void {
  queue = queue.then(() => authFetch(`${API_BASE}/api/onboarding/guide`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ status, step }), keepalive: true,
  })).catch(() => { /* the visit goes on; the next step saves again */ })
}
