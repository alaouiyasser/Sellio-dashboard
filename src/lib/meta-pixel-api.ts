// Meta Pixel + Conversions API settings (API: /api/integrations/:tenantId/meta-pixel, modules/meta-pixel).
// The access token is write-only: the API never sends it back, only `hasToken`. It is optional: without it the
// pixel runs in the browser only, and the server-side features (ConfirmedOrder, test event) are unavailable.
import { authFetch } from './api-fetch'
import { API_BASE } from './auth-client'

export interface MetaPixelSettings {
  pixelId: string | null; hasToken: boolean; testEventCode: string | null; enabled: boolean; sendConfirmedEvent: boolean
  /** When the saved test code stops being sent (24 h after it was set). Absent from an older API. */
  testEventCodeExpiresAt?: string | null
  lastTestAt: string | null; lastTestOk: boolean | null; lastError: string | null
}
export interface MetaPixelInput { pixelId: string; accessToken?: string; testEventCode?: string; enabled: boolean; sendConfirmedEvent: boolean }
export interface MetaTestResult { ok: boolean; httpStatus: number | null; eventsReceived: number | null; messages: string[]; fbtraceId: string | null; error: string | null }

/** Error with the form field the API blamed (pixelId, accessToken, testEventCode), to show it under that field. */
export class MetaPixelError extends Error { constructor(message: string, readonly field?: string) { super(message) } }

async function call<T>(tenantId: string, path: string, init?: RequestInit): Promise<T> {
  const res = await authFetch(`${API_BASE}/api/integrations/${encodeURIComponent(tenantId)}/meta-pixel${path}`, {
    credentials: 'include', headers: { 'Content-Type': 'application/json' }, ...init,
  })
  const data = await res.json().catch(() => ({})) as { success?: boolean; error?: { message?: string; field?: string } } & Partial<T>
  if (!res.ok || data?.success === false) throw new MetaPixelError(data?.error?.message || `Request failed (${res.status})`, data?.error?.field)
  return data as T
}

export const PIXEL_ID_RE = /^\d{8,20}$/

export const fetchMetaPixel = async (tenantId: string) => (await call<{ pixel: MetaPixelSettings }>(tenantId, '')).pixel
export const saveMetaPixel = async (tenantId: string, input: MetaPixelInput) =>
  (await call<{ pixel: MetaPixelSettings }>(tenantId, '', { method: 'PUT', body: JSON.stringify(input) })).pixel
export const deleteMetaPixel = async (tenantId: string) => (await call<{ pixel: MetaPixelSettings }>(tenantId, '', { method: 'DELETE' })).pixel
export const sendMetaTestEvent = async (tenantId: string) =>
  (await call<{ result: MetaTestResult }>(tenantId, '/test', { method: 'POST', body: '{}' })).result
