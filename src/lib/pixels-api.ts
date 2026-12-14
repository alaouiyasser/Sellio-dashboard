// The merchant's pixels on the Sellio store, several per platform (one per ad account, 10 at most).
// API: /api/integrations/:tenantId/meta-pixels and /tiktok-pixels (modules/meta-pixel, modules/tiktok-pixel).
// Tokens are write-only: the API never sends one back, only `hasToken`. Without a token a pixel runs in the browser
// only; the server-side features (Conversions API / Events API, test event, Meta ConfirmedOrder) need it.
import { authFetch } from './api-fetch'
import { API_BASE } from './auth-client'

export type PixelPlatform = 'meta' | 'tiktok'

export interface SavedPixel {
  pixelId: string; label: string | null; hasToken: boolean; enabled: boolean
  testEventCode: string | null; testEventCodeExpiresAt: string | null
  /** Meta only (custom ConfirmedOrder event). */
  sendConfirmedEvent?: boolean
  lastTestAt: string | null; lastTestOk: boolean | null; lastError: string | null
}
export interface PixelList { max: number; pixels: SavedPixel[] }
export interface PixelInput {
  pixelId: string; label: string; accessToken?: string; testEventCode: string; enabled: boolean; sendConfirmedEvent?: boolean
}
/** The platform's answer to a test event (Meta: events_received / fbtrace_id; TikTok: code / request_id). */
export interface PixelTestResult {
  ok: boolean; httpStatus: number | null; error: string | null
  eventsReceived?: number | null; fbtraceId?: string | null; messages?: string[]
  code?: number | null; requestId?: string | null
}

/** Error with the form field the API blamed (pixelId, accessToken, testEventCode), to show it under that field. */
export class PixelError extends Error { constructor(message: string, readonly field?: string, readonly status?: number) { super(message) } }

export const PIXEL_ID_RE: Record<PixelPlatform, RegExp> = { meta: /^\d{8,20}$/, tiktok: /^[A-Z0-9]{12,32}$/ }
export const LABEL_MAX = 40

/** What the merchant typed → the id the API expects (Meta: digits; TikTok: letters and digits, upper-cased). */
export function cleanPixelId(platform: PixelPlatform, raw: string): string {
  const s = raw.replace(/\s/g, '')
  return platform === 'tiktok' ? s.toUpperCase() : s
}

const path = (platform: PixelPlatform) => (platform === 'meta' ? 'meta-pixels' : 'tiktok-pixels')

async function call<T>(tenantId: string, platform: PixelPlatform, sub: string, init?: RequestInit): Promise<T> {
  const res = await authFetch(`${API_BASE}/api/integrations/${encodeURIComponent(tenantId)}/${path(platform)}${sub}`, {
    credentials: 'include', headers: { 'Content-Type': 'application/json' }, ...init,
  })
  const data = await res.json().catch(() => ({})) as { success?: boolean; error?: { message?: string; field?: string } } & Partial<T>
  if (!res.ok || data?.success === false) throw new PixelError(data?.error?.message || `Request failed (${res.status})`, data?.error?.field, res.status)
  return data as T
}

const list = (d: Partial<PixelList>): PixelList => ({ max: d.max ?? 10, pixels: Array.isArray(d.pixels) ? d.pixels : [] })
const one = (id: string) => `/${encodeURIComponent(id)}`

export const fetchPixels = async (tenantId: string, p: PixelPlatform) => list(await call<PixelList>(tenantId, p, ''))
export const addPixel = async (tenantId: string, p: PixelPlatform, input: PixelInput) =>
  list(await call<PixelList>(tenantId, p, '', { method: 'POST', body: JSON.stringify(input) }))
export const updatePixel = async (tenantId: string, p: PixelPlatform, pixelId: string, input: PixelInput) =>
  list(await call<PixelList>(tenantId, p, one(pixelId), { method: 'PUT', body: JSON.stringify(input) }))
export const removePixel = async (tenantId: string, p: PixelPlatform, pixelId: string) =>
  list(await call<PixelList>(tenantId, p, one(pixelId), { method: 'DELETE' }))
export const sendPixelTest = async (tenantId: string, p: PixelPlatform, pixelId: string) =>
  (await call<{ result: PixelTestResult }>(tenantId, p, `${one(pixelId)}/test`, { method: 'POST', body: '{}' })).result
