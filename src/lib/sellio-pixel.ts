// Sellio's OWN Meta Pixel (Sellio's ads → merchants signing up), on the signup pages only. Not the merchants'
// store pixel (components/storefront/MetaPixel.tsx). Inert without NEXT_PUBLIC_SELLIO_META_PIXEL_ID.
// The API sends the same CompleteRegistration by Conversions API with the same event id (metaEventId of the
// signup answer), so Meta counts it once.
import { PIXEL_ID_RE, attributionIds, installFbq, pixelActive } from './meta-pixel'

export const SELLIO_PIXEL_ID = (process.env.NEXT_PUBLIC_SELLIO_META_PIXEL_ID ?? '').trim()
const enabled = () => PIXEL_ID_RE.test(SELLIO_PIXEL_ID)

/** Loads the pixel and counts the page view (once per page load). quiet: inside the dashboard (see installFbq). */
export function sellioPageView(quiet = false): void {
  if (!enabled()) return
  try { if (installFbq(SELLIO_PIXEL_ID, { quiet })) (window as unknown as { fbq: (...a: unknown[]) => void }).fbq('track', 'PageView') } catch { /* never breaks signup */ }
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

const PAINS_RE = /^[a-z_]+(,[a-z_]+)*$/
const painsData = (pains: unknown) => (typeof pains === 'string' && PAINS_RE.test(pains) ? { pains } : {})

/**
 * SubmitApplication (standard event) = « marchand sérieux »: he just answered 6+ orders a day at step 1 of
 * /demarrer. The event Sellio's ads optimise on, so it leaves at once, without waiting for the end of the quiz.
 * The API gives the id (sellio_serious_<quiz session id>) once per quiz, and never for « 0 » or « 1 à 5 ».
 */
export function sellioTrackSerious(eventId: unknown, ordersPerDay: string | null): void {
  if (!enabled() || typeof eventId !== 'string' || !/^sellio_serious_[0-9a-f-]{36}$/.test(eventId)) return
  sellioPageView()
  if (!pixelActive()) return
  try { (window as unknown as { fbq: (...a: unknown[]) => void }).fbq('track', 'SubmitApplication', { orders_per_day: ordersPerDay ?? '' }, { eventID: eventId }) } catch { /* never breaks the quiz */ }
}

/**
 * QualifiedLead (custom event): the quiz /demarrer is passed. Same id as the API's Conversions API event
 * (sellio_qualified_<quiz session id>), custom_data pains = comma-separated codes. Stopped visitors get nothing.
 */
export async function sellioTrackQualified(metaEventId: unknown, ordersPerDay: string | null, pains?: string): Promise<void> {
  if (!enabled() || typeof metaEventId !== 'string' || !/^sellio_qualified_[0-9a-f-]{36}$/.test(metaEventId)) return
  sellioPageView()
  if (!pixelActive()) return
  try { (window as unknown as { fbq: (...a: unknown[]) => void }).fbq('trackCustom', 'QualifiedLead', { orders_per_day: ordersPerDay ?? '', ...painsData(pains) }, { eventID: metaEventId }) } catch { return }
  await new Promise((r) => setTimeout(r, 600))
}

/**
 * Lead (standard event): the merchant connected an API carrier himself or asked for a setup. Sent once, with the
 * API's id (sellio_lead_<tenant id>) so Meta merges it with the Conversions API event.
 */
export async function sellioTrackLead(leadEventId: unknown, pains?: string): Promise<void> {
  if (!enabled() || typeof leadEventId !== 'string' || !/^sellio_lead_[0-9a-f-]{36}$/.test(leadEventId)) return
  sellioPageView(true)
  if (!pixelActive()) return
  try { (window as unknown as { fbq: (...a: unknown[]) => void }).fbq('track', 'Lead', painsData(pains), { eventID: leadEventId }) } catch { return }
  await new Promise((r) => setTimeout(r, 600))
}
