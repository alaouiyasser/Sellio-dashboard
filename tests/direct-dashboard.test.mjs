// An activated account goes straight into its dashboard (founder, 26 Dec 2026): no delivery page and no plan wall
// in front of it; the delivery company, the store or the site are steps of « Démarrer avec Sellio ».
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import * as K from '../src/lib/checklist.ts'
const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8')

test('delivery step: a linked company is named; one Sellio does not work with is said plainly, with the linked ones and help', () => {
  const ozon = K.carrierStepCopy({ slug: 'ozon', name: 'Ozon Express', supported: true })
  assert.equal(ozon.title, 'Connectez {0}'); assert.deepEqual(ozon.titleVars, ['Ozon Express'])
  assert.equal(ozon.action.href, '/livraison'); assert.equal(ozon.help, null)
  const oli = K.carrierStepCopy({ slug: null, name: 'Olivraison', supported: false })
  assert.match(oli.hint, /n’est pas encore reliée à Sellio/)
  assert.deepEqual(oli.hintVars, ['Olivraison', K.LINKED_CARRIERS])
  assert.equal(oli.help.href, '/configuration/livraison')            // the team's help, never a dead end
  assert.equal(K.carrierStepCopy(null).action.href, '/livraison')
  assert.equal(K.STEP_COPY.plan.action.href, '/billing')
})

test('no plan: a bar over the dashboard, never the full-screen picker; no page forced before the dashboard', () => {
  const gate = read('../src/components/billing/BillingGate.tsx')
  assert.match(gate, /modular\.state === 'none'\) \{\s*return \(\s*<>/)
  assert.doesNotMatch(gate, /<PlanPicker/)
  const shell = read('../src/components/layout/AppShell.tsx')
  assert.doesNotMatch(shell, /configuration\/livraison/)
  assert.match(read('../src/app/en-attente/page.tsx'), /status === 409\) \{ window\.location\.replace\('\/dashboard'\)/)
  assert.match(read('../src/app/configuration/livraison/page.tsx'), /Plus tard : ouvrir mon dashboard/)
})
