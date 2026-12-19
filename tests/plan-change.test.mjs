// Changing or cancelling a plan (19 Dec 2026: Essentiel picked by mistake, no way back): what each click does,
// said before it is sent, the message after it and the undo offered. Same rules as the API's choosePlan /
// cancelPending. Run: npm test (Node ≥ 22.18 strips the types of src/lib/billing.ts).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import * as B from '../src/lib/billing.ts'

const prices = { plans: { essentiel: 50, site_flat: 189 }, siteCommissionRate: 0.005, graceDays: 0 }
const f = { dh: (n) => `${n} DH`, date: (d) => `[${d}]`, pct: (r) => `${r * 100} %` }
const ctx = (o = {}) => ({ state: 'active', plan: null, pendingPlan: null, periodEnd: null, paymentDeclared: false, today: '2026-12-19', ...o })
const texts = (c) => c.lines.map((l) => l.msg)

test('no plan: a first choice, nothing paid now, its price said', () => {
  const c = B.planChange(ctx({ state: 'none' }), 'essentiel', prices, f)
  assert.equal(c.kind, 'choose')
  assert.equal(c.confirm, null)
  assert.deepEqual(c.title, { msg: 'Choisir la formule {0} ?', vars: ['Essentiel'] })
  assert.deepEqual(c.lines[0], { msg: 'Prix : {0} par mois, payé par virement.', vars: ['50 DH'] })
  assert.ok(texts(c).includes('Rien n’est payé maintenant : l’équipe Sellio vous appelle pour activer la formule.'))
  const pct = B.planChange(ctx({ state: 'none' }), 'site_pct', prices, f)
  assert.deepEqual(pct.lines[0].vars, ['0.5 %'])
})

test('a choice not activated yet (the founder’s case): another plan replaces it, the same plan does nothing, it can be cancelled', () => {
  const pending = ctx({ state: 'setup', plan: 'essentiel' })
  assert.equal(B.planChange(pending, 'essentiel', prices, f), null)
  const c = B.planChange(pending, 'site_pct', prices, f)
  assert.equal(c.kind, 'replace_choice')
  assert.equal(c.tone, 'brand')
  assert.equal(c.confirm, null)
  assert.deepEqual(c.title.vars, ['Essentiel', 'Site au pourcentage'])
  assert.ok(texts(c).includes('Votre demande {0} est annulée. Rien n’a été payé.'))
  const x = B.pendingCancel(pending)
  assert.equal(x.cta, 'Annuler ma demande')
  assert.deepEqual(x.title.vars, ['Essentiel'])
  assert.equal(B.pendingCancel(ctx({ plan: 'site_pct' })), null)
  assert.equal(B.pendingCancel(ctx({ state: 'none' })), null)
})

test('Site → Essentiel: at once, confirmed, paid Site days lost (forfait only), store offline, first month due', () => {
  const c = B.planChange(ctx({ plan: 'site_flat', periodEnd: '2027-01-10' }), 'essentiel', prices, f)
  assert.equal(c.kind, 'essentiel_now')
  assert.equal(c.confirm, 'essentiel_now')
  assert.equal(c.tone, 'warning')
  assert.ok(c.lines.some((l) => l.msg.startsWith('Les jours déjà payés de Site forfait') && l.vars[0] === '[2027-01-10]'))
  assert.ok(texts(c).includes('Votre boutique Sellio doit être hors ligne : l’Essentiel ne la publie pas.'))
  assert.ok(texts(c).includes('Le premier mois est à payer tout de suite : Sellio est bloqué jusqu’à la validation du virement (vos commandes sont gardées).'))
  const fromPct = B.planChange(ctx({ plan: 'site_pct' }), 'essentiel', { ...prices, graceDays: 3 }, f)
  assert.ok(!texts(fromPct).some((m) => m.startsWith('Les jours déjà payés')))
  assert.ok(fromPct.lines.some((l) => l.vars?.[0] === 3 && l.msg.includes('jour(s) de grâce')))
})

test('Essentiel → Site au pourcentage: at once, confirmed with site_pct_now; Essentiel → Site forfait: a request', () => {
  const c = B.planChange(ctx({ plan: 'essentiel', periodEnd: '2027-01-05' }), 'site_pct', prices, f)
  assert.equal(c.kind, 'site_pct_now')
  assert.equal(c.confirm, 'site_pct_now')
  assert.equal(c.tone, 'warning')
  assert.ok(c.lines.some((l) => l.msg === 'Les jours d’Essentiel déjà payés (jusqu’au {0}) ne sont pas remboursés.' && l.vars[0] === '[2027-01-05]'))
  const expired = B.planChange(ctx({ state: 'blocked', plan: 'essentiel', periodEnd: '2026-12-01' }), 'site_pct', prices, f)
  assert.ok(!texts(expired).some((m) => m.startsWith('Les jours d’Essentiel')))      // nothing paid left to lose
  const r = B.planChange(ctx({ plan: 'essentiel' }), 'site_flat', prices, f)
  assert.equal(r.kind, 'request')
  assert.equal(r.confirm, null)
  assert.equal(B.planChange(ctx({ plan: 'essentiel', pendingPlan: 'site_flat' }), 'site_flat', prices, f), null)
  const x = B.pendingCancel(ctx({ plan: 'essentiel', pendingPlan: 'site_flat' }))
  assert.deepEqual(x.title.vars, ['Site forfait'])
  assert.equal(x.cta, 'Annuler le changement')
})

test('Site ↔ Site: on the 1st of next month; a waiting plan payment blocks every change', () => {
  const c = B.planChange(ctx({ plan: 'site_pct' }), 'site_flat', prices, f)
  assert.equal(c.kind, 'next_month')
  assert.ok(texts(c).includes('Le premier mois de Site forfait est à payer par virement.'))
  assert.equal(B.planChange(ctx({ plan: 'site_flat' }), 'site_pct', prices, f).lines.length, 2)
  assert.ok(B.planChangeBlocked(ctx({ plan: 'essentiel', paymentDeclared: true })))
  assert.equal(B.planChangeBlocked(ctx({ plan: 'essentiel' })), null)
  assert.equal(B.planChangeBlocked(ctx({ state: 'none', paymentDeclared: true })), null)
})

test('after the call: a message for every API action, and an undo only where a click puts it back', () => {
  for (const a of ['chosen', 'pending_changed', 'choice_canceled', 'switch_requested', 'switch_cleared', 'upgrade_requested', 'switched_to_essentiel', 'switched_to_site_pct']) {
    assert.ok(B.planActionText(a, 'site_pct', '2027-01-01', f), a)
  }
  assert.equal(B.planActionText('pending_unchanged', 'site_pct', null, f), null)
  assert.deepEqual(B.planActionText('switch_requested', 'site_flat', '2027-01-01', f), { msg: 'Passage à {0} prévu le {1}.', vars: ['Site forfait', '[2027-01-01]'] })
  assert.deepEqual(B.planUndo('pending_changed', 'site_pct', 'essentiel', 'essentiel'), { call: 'choose', plan: 'essentiel' })
  assert.deepEqual(B.planUndo('choice_canceled', 'essentiel', 'essentiel', 'essentiel'), { call: 'choose', plan: 'essentiel' })
  assert.deepEqual(B.planUndo('chosen', 'site_pct', null, null), { call: 'cancel' })
  assert.deepEqual(B.planUndo('switch_requested', 'site_flat', 'site_pct', 'site_pct'), { call: 'cancel' })
  assert.deepEqual(B.planUndo('upgrade_requested', 'site_flat', 'essentiel', 'essentiel'), { call: 'cancel' })
  assert.deepEqual(B.planUndo('switch_cleared', 'site_flat', 'essentiel', 'essentiel'), { call: 'choose', plan: 'site_flat' })
  assert.equal(B.planUndo('switch_cleared', 'site_pct', 'essentiel', 'essentiel'), null)   // would apply at once
  assert.equal(B.planUndo('switched_to_essentiel', 'essentiel', 'site_pct', 'site_pct'), null)
  assert.equal(B.planUndo('switched_to_site_pct', 'site_pct', 'essentiel', 'essentiel'), null)
})

test('PlanPicker: every plan click goes through the dialog, the confirm word comes from the rule, cancel is wired', () => {
  const src = readFileSync(new URL('../src/components/billing/PlanPicker.tsx', import.meta.url), 'utf8')
  assert.match(src, /billingApi\.choosePlan\(dialog\.plan, dialog\.confirm\)/)
  assert.match(src, /billingApi\.cancelPendingPlan\(\)/)
  assert.doesNotMatch(src, /'essentiel_now'/)
  const dlg = readFileSync(new URL('../src/components/billing/PlanChangeDialog.tsx', import.meta.url), 'utf8')
  assert.match(dlg, /aria-modal="true"/)
  assert.match(dlg, /e\.key === 'Escape' && !busy/)
  const page = readFileSync(new URL('../src/app/(dashboard)/billing/page.tsx', import.meta.url), 'utf8')
  assert.match(page, /paymentDeclared=\{sub\.paymentDeclared\}/)
})

test('admin queue: a choice not activated yet (no transfer declared) can be cancelled by the founder', () => {
  const page = readFileSync(new URL('../src/app/admin/billing/page.tsx', import.meta.url), 'utf8')
  assert.match(page, /!s\.payment_ref \? \(\) => cancelChoice\(s\)/)
  assert.match(readFileSync(new URL('../src/lib/admin-billing-api.ts', import.meta.url), 'utf8'), /\/subscriptions\/\$\{id\(s\)\}\/cancel-choice/)
})

test('7-day limit: the plan buttons wait until the next allowed change; a choice not activated yet is never limited', async () => {
  const B = await import('../src/lib/billing.ts')
  const now = Date.parse('2027-01-10T12:00:00Z')
  const soon = '2027-01-15T09:30:00.000Z', past = '2027-01-09T09:30:00.000Z'
  assert.equal(B.planChangeCooldown({ state: 'active', nextChangeAt: soon }, now), soon)
  assert.equal(B.planChangeCooldown({ state: 'grace', nextChangeAt: soon }, now), soon)
  assert.equal(B.planChangeCooldown({ state: 'active', nextChangeAt: past }, now), null)
  assert.equal(B.planChangeCooldown({ state: 'active', nextChangeAt: null }, now), null)
  assert.equal(B.planChangeCooldown({ state: 'active' }, now), null)
  assert.equal(B.planChangeCooldown({ state: 'setup', nextChangeAt: soon }, now), null)
  assert.equal(B.planChangeCooldown({ state: 'none', nextChangeAt: soon }, now), null)
  const { readFileSync } = await import('node:fs')
  const picker = readFileSync(new URL('../src/components/billing/PlanPicker.tsx', import.meta.url), 'utf8')
  assert.match(picker, /planChangeCooldown\(ctx\)/)
  assert.match(picker, /!blocked && !lockedUntil \? planChange/)
  for (const lang of ['en', 'ar', 'es']) {
    const d = JSON.parse(readFileSync(new URL(`../messages/ui/${lang}.json`, import.meta.url), 'utf8'))
    assert.ok(d['Prochain changement de formule possible le {0} à {1}.'], lang)
    assert.ok(d['La formule ne change qu’une fois tous les 7 jours.'], lang)
  }
})
