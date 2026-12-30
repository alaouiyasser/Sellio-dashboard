// Founder's « Liste d'appels »: one page per status (founder's ask, 29 Dec 2026). Pure rules, tested in
// tests/call-stages.test.mjs. The page comes from the API (call-queue.ts callStage); stageOf() is the same rule for an
// older API answer. Nothing here sends anything to a merchant.
import type { CallItem, CallStage, CallState } from '@/lib/admin-api'

export const STAGES: { id: CallStage; label: string; empty: string }[] = [
  { id: 'a_appeler', label: 'À appeler', empty: 'Personne à appeler pour la première fois.' },
  { id: 'planifie', label: 'Planifiés', empty: 'Aucun appel planifié. « Planifier » sur une carte lui donne une heure.' },
  { id: 'sans_reponse', label: 'Pas répondu', empty: 'Personne en attente de réponse.' },
  { id: 'interesse', label: 'Intéressés', empty: 'Pas encore d’intéressé à suivre.' },
  { id: 'ferme', label: 'Fermés', empty: 'Aucun dossier fermé.' },
]
export const isStage = (x: unknown): x is CallStage => STAGES.some((s) => s.id === x)

const CLOSED = new Set(['pas_interesse', 'pas_serieux', 'mauvais_numero', 'retire'])

/** Same rule as the API (call-queue.ts callStage). */
export function stageOf(s: CallState | null | undefined): CallStage {
  if (!s) return 'a_appeler'
  if (s.callbackAt && !s.closed) return 'planifie'
  if (!s.last) return 'a_appeler'
  if (s.closed || CLOSED.has(s.last.outcome)) return 'ferme'
  if (s.last.outcome === 'injoignable' || s.last.outcome === 'whatsapp_envoye') return 'sans_reponse'
  if (s.last.outcome === 'interesse' || s.last.outcome === 'parle_sans_suite') return 'interesse'
  return 'a_appeler'
}
export const itemStage = (it: Pick<CallItem, 'stage' | 'calls'>): CallStage => it.stage ?? stageOf(it.calls)

/** The day of a time, in the founder's own time zone (Morocco). */
const dayKey = (d: Date) => d.toLocaleDateString('fr-CA', { timeZone: 'Africa/Casablanca' })

export type PlannedGroup = 'retard' | 'aujourdhui' | 'demain' | 'plus_tard'
export const PLANNED_GROUPS: { id: PlannedGroup; label: string }[] = [
  { id: 'retard', label: 'Maintenant / en retard' },
  { id: 'aujourdhui', label: 'Aujourd’hui' },
  { id: 'demain', label: 'Demain' },
  { id: 'plus_tard', label: 'Plus tard' },
]
export function plannedGroup(at: string, now = new Date()): PlannedGroup {
  const t = new Date(at)
  if (t.getTime() <= now.getTime()) return 'retard'
  if (dayKey(t) === dayKey(now)) return 'aujourdhui'
  if (dayKey(t) === dayKey(new Date(now.getTime() + 86_400_000))) return 'demain'
  return 'plus_tard'
}

const RANK = { hot: 0, warm: 1, normal: 2, zero: 3 } as const
const lastAt = (it: Pick<CallItem, 'calls'>) => it.calls?.lastCall?.at ?? it.calls?.last?.at ?? ''

/** Order inside each page: planned by time; no answer: biggest first, then the one tried longest ago; the rest
 *  biggest first (the API order) except « Fermés », newest first. */
export function sortStage<T extends Pick<CallItem, 'priority' | 'calls' | 'waitingSince'>>(stage: CallStage, items: T[]): T[] {
  const list = [...items]
  if (stage === 'planifie') return list.sort((a, b) => (a.calls?.callbackAt ?? '').localeCompare(b.calls?.callbackAt ?? ''))
  if (stage === 'ferme') return list.sort((a, b) => lastAt(b).localeCompare(lastAt(a)))
  if (stage === 'sans_reponse') return list.sort((a, b) => RANK[a.priority] - RANK[b.priority] || lastAt(a).localeCompare(lastAt(b)))
  return list.sort((a, b) => RANK[a.priority] - RANK[b.priority] || a.waitingSince.localeCompare(b.waitingSince))
}

/** « Aujourd'hui : 3 appels prévus, prochain à 15:00 avec X » — the planning line at the top of the page. */
export function todayPlan<T extends Pick<CallItem, 'name' | 'calls'> & { stage?: CallStage }>(items: T[], now = new Date()):
  { today: number; late: number; next: { name: string; at: string } | null } {
  const planned = items.filter((i) => itemStage(i as Pick<CallItem, 'stage' | 'calls'>) === 'planifie' && i.calls?.callbackAt)
    .sort((a, b) => a.calls!.callbackAt!.localeCompare(b.calls!.callbackAt!))
  const late = planned.filter((i) => plannedGroup(i.calls!.callbackAt!, now) === 'retard').length
  const today = planned.filter((i) => plannedGroup(i.calls!.callbackAt!, now) === 'aujourdhui').length
  const n = planned.find((i) => plannedGroup(i.calls!.callbackAt!, now) === 'aujourdhui')
  return { today, late, next: n ? { name: n.name, at: n.calls!.callbackAt! } : null }
}

/** « 15:00 », « demain 10:00 », « 2 janv. 10:00 », in Morocco time. */
export function whenText(at: string, now = new Date()): string {
  const t = new Date(at)
  const hm = t.toLocaleTimeString('fr-FR', { timeZone: 'Africa/Casablanca', hour: '2-digit', minute: '2-digit' })
  const g = plannedGroup(at, now)
  if (dayKey(t) === dayKey(now)) return hm
  if (g === 'demain') return `demain ${hm}`
  if (dayKey(t) === dayKey(new Date(now.getTime() - 86_400_000))) return `hier ${hm}`
  return `${t.toLocaleDateString('fr-FR', { timeZone: 'Africa/Casablanca', day: 'numeric', month: 'short' })} ${hm}`
}

/** Was the planned time chosen by the merchant at the end of his sign-up (not by the founder)? */
export function plannedByMerchant(it: Pick<CallItem, 'calls' | 'contact'>): boolean {
  const at = it.calls?.callbackAt
  if (!at || !it.contact || it.contact.at !== at) return false
  return !(it.calls?.last && it.calls.last.callbackAt === at && it.calls.last.at > it.contact.chosenAt)
}
