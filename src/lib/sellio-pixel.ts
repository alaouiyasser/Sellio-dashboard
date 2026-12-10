// Sellio's OWN Meta Pixel (Sellio's ads → merchants signing up), on the signup pages only. Not the merchants'
// store pixel (components/storefront/MetaPixel.tsx). Inert without NEXT_PUBLIC_SELLIO_META_PIXEL_ID.
// The API sends the same CompleteRegistration by Conversions API with the same event id (metaEventId of the
// signup answer), so Meta counts it once.
import { PIXEL_ID_RE, attributionIds, installFbq, pixelActive } from './meta-pixel'

export const SELLIO_PIXEL_ID = (process.env.NEXT_PUBLIC_SELLIO_META_PIXEL_ID ?? '').trim()
const enabled = () => PIXEL_ID_RE.test(SELLIO_PIXEL_ID)

/** Loads the pixel and counts the page view (once per page load). */
export function sellioPageView(): void {
  if (!enabled()) return
  try { if (installFbq(SELLIO_PIXEL_ID)) (window as unknown as { fbq: (...a: unknown[]) => void }).fbq('track', 'PageView') } catch { /* never breaks signup */ }
}

/** Meta cookies (_fbp, _fbc or ?fbclid=) sent with the signup, for the API's later server events. */
export function sellioSignupMeta(): { fbp?: string; fbc?: string } | undefined {
  if (!enabled() || typeof document === 'undefined') return undefined
  try {
    const { fbp, fbc } = attributionIds(document.cookie, location.search)
    return { ...(fbp ? { fbp } : {}), ...(fbc ? { fbc } : {}) }
  } catch { return undefined }
}

/**
 * CompleteRegistration with the API's event id, then a short wait so the request leaves before the page
 * changes. No id (older API) or no pixel → nothing, and no wait.
 */
export async function sellioTrackSignup(metaEventId: unknown): Promise<void> {
  if (!enabled() || typeof metaEventId !== 'string' || !/^sellio_signup_[0-9a-f-]{36}$/.test(metaEventId)) return
  sellioPageView()
  if (!pixelActive()) return
  try { (window as unknown as { fbq: (...a: unknown[]) => void }).fbq('track', 'CompleteRegistration', {}, { eventID: metaEventId }) } catch { return }
  await new Promise((r) => setTimeout(r, 600))
}

/** Pure: a SetupCompleted id from the API (`sellio_setup_<tenant uuid>`), else null. */
export function setupEventIdOf(v: unknown): string | null {
  return typeof v === 'string' && /^sellio_setup_[0-9a-f-]{36}$/.test(v) ? v : null
}

/**
 * SetupCompleted (custom event): the merchant has a store or a connected site AND a carrier with an API.
 * Same id as the API's Conversions API event. Fired once per browser (localStorage), the API sends the id
 * only during the 48 h Meta deduplicates in.
 */
export function sellioTrackSetup(metaEventId: unknown): void {
  const id = setupEventIdOf(metaEventId)
  if (!enabled() || !id || typeof window === 'undefined') return
  const key = `sellio_px_${id}`
  try { if (window.localStorage.getItem(key)) return } catch { /* private mode: fire anyway, Meta dedups by id */ }
  sellioPageView()
  if (!pixelActive()) return
  try { (window as unknown as { fbq: (...a: unknown[]) => void }).fbq('trackCustom', 'SetupCompleted', {}, { eventID: id }) } catch { return }
  try { window.localStorage.setItem(key, '1') } catch { /* ignore */ }
}

/**
 * QualifiedLead (custom event): the merchant already has orders (1-5 a day and up). Same id as the API's
 * Conversions API event. « 0 » gets no event: the API returns no id.
 */
export async function sellioTrackQualified(metaEventId: unknown, ordersPerDay: string): Promise<void> {
  if (!enabled() || typeof metaEventId !== 'string' || !/^sellio_qualified_[0-9a-f-]{36}$/.test(metaEventId)) return
  sellioPageView()
  if (!pixelActive()) return
  try { (window as unknown as { fbq: (...a: unknown[]) => void }).fbq('trackCustom', 'QualifiedLead', { orders_per_day: ordersPerDay }, { eventID: metaEventId }) } catch { return }
  await new Promise((r) => setTimeout(r, 600))
}
