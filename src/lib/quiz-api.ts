// Signup quiz /demarrer → API /api/quiz/* (sellio/apps/api/src/routes/quiz.routes.ts) and the account
// creation that follows (Google via /auth/callback, or WhatsApp + email + password in one step: /api/auth/quiz-signup).
// The quiz session lives in an httpOnly cookie set by the API (same origin through the /api rewrite).
import { API_BASE } from './auth-client'
import { deviceSignals } from './device-id'
import { turnstileToken } from './turnstile'
import { visitorProof } from './visitor'
import { attributionFromUrl, isMoroccanMobile, visibleSteps } from './quiz-rules'

export { attributionFromUrl, isMoroccanMobile, visibleSteps }

export const ORDER_BUCKETS = ['0', '1-5', '6-15', '16-30', '30+'] as const
export const PAINS = ['no_site', 'messages_overload', 'carrier_entry', 'disorganized', 'other'] as const
export const ORDER_SOURCES = ['instagram_dm', 'whatsapp', 'site', 'plusieurs'] as const
export const WEBSITES = ['non', 'shopify', 'youcan', 'woocommerce', 'autre'] as const
export type Pain = (typeof PAINS)[number]

export interface QuizAnswers {
  orders_bucket: string | null; pains: string[] | null; pain_other: string | null; order_source: string | null
  website: string | null; carrier_choice: string | null; carrier_other_name: string | null
  shop_name: string | null; full_name: string | null; city: string | null; phone: string | null; shop_link: string | null
}
export interface QuizView { sessionId: string; status: string; step: number; totalSteps: number; answers: QuizAnswers }
export type QuizState =
  /** seriousEventId: only in the answer that recorded « marchand sérieux » (sellioTrackSerious): the last question, or the shop
   *  details when the API was not sure before. No id = nothing for Meta (test, robot, duplicate), the sign-up goes on. */
  | ({ kind: 'quiz'; seriousEventId: string | null } & QuizView)
  | { kind: 'locked'; until: string; instagramUrl: string | null }
  | { kind: 'no_carrier' }
  | { kind: 'passed'; seriousEventId?: string | null; qualifiedEventId: string | null; pains: string; ordersPerDay: string | null; phone: string | null; answers?: QuizAnswers | null }
export interface QuizCarrier { slug: string; name: string }

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Json = Record<string, any>

export class QuizApiError extends Error { constructor(message: string, public status: number, public data: Json) { super(message) } }

async function post(path: string, body: Record<string, unknown> = {}): Promise<Json> {
  const signals = await deviceSignals()
  const res = await fetch(`${API_BASE}${path}`, {
    method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' },
    // visitor: counts only (lib/visitor.ts), the API decides with them if the ad events may leave.
    body: JSON.stringify({ ...signals, visitor: visitorProof(), ...body }),
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok || data.ok === false) throw new QuizApiError(String(data.error ?? 'Réessayez dans un instant'), res.status, data)
  return data
}

function toState(d: Json): QuizState {
  if (d.locked) return { kind: 'locked', until: d.until, instagramUrl: d.instagramUrl ?? null }
  if (d.stop === 'no_carrier') return { kind: 'no_carrier' }
  if (d.passed) return { kind: 'passed', seriousEventId: d.seriousEventId ?? null, qualifiedEventId: d.qualifiedEventId ?? null, pains: d.pains ?? '', ordersPerDay: d.ordersPerDay ?? null, phone: d.phone ?? null }
  if (d.status === 'passed') return { kind: 'passed', qualifiedEventId: null, pains: '', ordersPerDay: d.answers?.orders_bucket ?? null, phone: d.answers?.phone ?? null, answers: d.answers ?? null }
  return { kind: 'quiz', sessionId: d.sessionId, status: d.status, step: d.step, totalSteps: d.totalSteps, answers: d.answers, seriousEventId: d.seriousEventId ?? null }
}

export const quizApi = {
  options: async (): Promise<{ carriers: QuizCarrier[]; instagramUrl: string | null }> => {
    const res = await fetch(`${API_BASE}/api/quiz/options`, { credentials: 'include' })
    const d = await res.json().catch(() => ({}))
    return { carriers: Array.isArray(d.carriers) ? d.carriers : [], instagramUrl: d.instagramUrl ?? null }
  },
  start: async (attribution: Record<string, string>, locale: 'fr' | 'ar') => toState(await post('/api/quiz/start', { ...attribution, locale })),
  restart: async (attribution: Record<string, string>, locale: 'fr' | 'ar') => toState(await post('/api/quiz/restart', { ...attribution, locale })),
  /** « 0 » → locked state (with the date), « none » → no_carrier, otherwise the next question. */
  answer: async (body: { step: number; value?: string; values?: string[]; other?: string; otherName?: string }) =>
    toState(await post('/api/quiz/answer', body.step === 5 ? { ...body, turnstile: await turnstileToken() } : body)),
  submit: async (identity: { shopName: string; fullName: string; city: string; phone: string; shopLink: string }) =>
    toState(await post('/api/quiz/submit', { ...identity, turnstile: await turnstileToken() })),
  /** Last page: the account in one step. Login = WhatsApp number + password (loginEmail), the email is the contact email. */
  quizSignup: (b: { phone: string; email?: string; password: string }) =>
    post('/api/auth/quiz-signup', b) as Promise<{ ok: true; loginEmail: string; metaEventId?: string }>,
}
