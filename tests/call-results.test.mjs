// Call results in the founder's call list (26 Dec 2026), one page per status and planned calls (29 Dec 2026).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import * as S from '../src/lib/call-stages.ts'

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8')
const st = (outcome, callbackAt = null, extra = {}) => ({
  history: [], attempts: 1, last: { outcome, at: '2026-12-29T09:00:00Z', callbackAt, note: null }, callbackAt, callbackDue: false,
  closed: ['pas_interesse', 'pas_serieux', 'mauvais_numero', 'retire'].includes(outcome), ...extra,
})

test('four result buttons + « Autre », « Planifier » asks when (quick times or a date), history with dates', () => {
  const c = read('../src/components/admin/CallResults.tsx')
  assert.match(c, /aria-label="Autre résultat"/)
  for (const l of ['Pas répondu', 'Planifier', 'Intéressé', 'Pas intéressé']) assert.ok(c.includes(` ${l}\n`) || c.includes(`'${l}'`) || c.includes(`${l}<`), l)
  assert.match(c, /const MORE: CallOutcome\[\] = \['whatsapp_envoye', 'mauvais_numero', 'pas_serieux', 'retire'\]/)
  assert.match(c, /save\(plan\?\.answered \? 'rappeler' : 'planifie', d\)/) // a planned call is not a call, unless he answered
  assert.match(c, /Dans 1 h[\s\S]*Ce soir 19 h[\s\S]*Demain 10 h[\s\S]*Demain 18 h/)
  assert.match(c, /Vous recevrez une notification à cette heure/)
  assert.match(c, /dateFr\(h\.at, true\)/)
  const page = read('../src/app/admin/stores/page.tsx')
  assert.match(page, /<CallResults item=\{it\} ready=\{queue\?\.resultsReady === true\}/)
  assert.match(page, /<CallStatusBadge calls=\{it\.calls\} \/>/)
})

test('the page of each person, the same rule as the API', () => {
  assert.equal(S.stageOf(null), 'a_appeler')
  assert.equal(S.stageOf({ history: [], attempts: 0, last: null, callbackAt: null, callbackDue: false, closed: false }), 'a_appeler')
  assert.equal(S.stageOf(st('injoignable')), 'sans_reponse')
  assert.equal(S.stageOf(st('whatsapp_envoye')), 'sans_reponse')
  assert.equal(S.stageOf(st('interesse')), 'interesse')
  assert.equal(S.stageOf(st('mauvais_numero')), 'ferme')
  assert.equal(S.stageOf(st('planifie', '2026-12-29T15:00:00Z')), 'planifie')
  assert.equal(S.stageOf(st('interesse', null, { callbackAt: '2026-12-29T10:00:00Z' })), 'planifie') // the merchant's own slot
  assert.equal(S.itemStage({ stage: 'ferme', calls: null }), 'ferme') // the API's answer wins
  assert.deepEqual(S.STAGES.map((s) => s.label), ['À appeler', 'Planifiés', 'Pas répondu', 'Intéressés', 'Fermés'])
})

test('planned calls: late / today / tomorrow / later in Morocco time, sorted by time, today line', () => {
  const now = new Date('2026-12-29T13:00:00Z')
  assert.equal(S.plannedGroup('2026-12-29T12:00:00Z', now), 'retard')
  assert.equal(S.plannedGroup('2026-12-29T23:30:00Z', now), 'aujourdhui')
  assert.equal(S.plannedGroup('2026-12-30T10:00:00Z', now), 'demain')
  assert.equal(S.plannedGroup('2027-01-02T10:00:00Z', now), 'plus_tard')
  assert.equal(S.whenText('2026-12-29T15:00:00Z', now), '15:00')
  assert.equal(S.whenText('2026-12-30T10:00:00Z', now), 'demain 10:00')
  assert.equal(S.whenText('2026-12-28T18:00:00Z', now), 'hier 18:00')
  const item = (name, at, priority = 'normal') => ({ name, priority, waitingSince: '2026-12-28', stage: 'planifie', calls: st('planifie', at) })
  const items = [item('B', '2026-12-29T18:00:00Z'), item('A', '2026-12-29T15:00:00Z'), item('Late', '2026-12-29T10:00:00Z')]
  assert.deepEqual(S.sortStage('planifie', items).map((i) => i.name), ['Late', 'A', 'B'])
  assert.deepEqual(S.todayPlan(items, now), { today: 2, late: 1, next: { name: 'A', at: '2026-12-29T15:00:00Z' } })
  // No answer: biggest first, then tried longest ago.
  const na = (name, priority, at) => ({ name, priority, waitingSince: '2026-12-01', calls: { ...st('injoignable'), lastCall: { outcome: 'injoignable', at, callbackAt: null, note: null } } })
  assert.deepEqual(S.sortStage('sans_reponse', [na('n2', 'normal', '2026-12-28'), na('h', 'hot', '2026-12-29'), na('n1', 'normal', '2026-12-27')]).map((i) => i.name), ['h', 'n1', 'n2'])
})

test('the merchant’s own slot is told apart from the founder’s planned time', () => {
  const contact = { channel: 'whatsapp', at: '2026-12-29T10:00:00Z', chosenAt: '2026-12-28T20:00:00Z' }
  assert.equal(S.plannedByMerchant({ contact, calls: { ...st('injoignable'), last: { outcome: 'injoignable', at: '2026-12-28T10:00:00Z', callbackAt: null, note: null }, callbackAt: contact.at } }), true)
  assert.equal(S.plannedByMerchant({ contact, calls: st('planifie', '2026-12-29T16:00:00Z') }), false)
  assert.equal(S.plannedByMerchant({ contact: null, calls: st('planifie', '2026-12-29T16:00:00Z') }), false)
})

test('a phone reminder opens the right page and card; reminders can be turned on from « Planifiés »', () => {
  const page = read('../src/app/admin/stores/page.tsx')
  assert.match(page, /const k = p\.get\('k'\), t = p\.get\('tab'\)/)
  assert.match(page, /if \(it\) \{ setTabState\(itemStage\(it\)\); setFocus\(it\.key\); scrollToCard\(it\.key\) \}/)
  assert.match(page, /id=\{`call-\$\{it\.key\}`\}/)
  assert.match(page, /Activer les rappels/)
  assert.match(page, /<DraftStoresCard \/>/) // the store tools keep their own page
  const push = read('../src/lib/founder-push.ts')
  assert.match(push, /adminApi\.pushSubscribe\(sub\.endpoint\)/)
})
