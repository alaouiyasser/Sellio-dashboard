// Carrier account problems on the order page and the carrier card (src/lib/carrier-problem-rules.ts,
// src/lib/carrier-problems.ts, CarrierProblemNotice, ShipPanel). Run: npm test
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { failedCarrier, pickCarrier } from '../src/lib/carrier-problem-rules.ts'

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8')
const warn = { code: 'ameex_no_sender', level: 'warning', detail: '', since: null }
const blocked = { code: 'key_refused', level: 'blocked', detail: '', since: null }

test('failedCarrier: the carrier of the last « Erreur envoi <carrier>: … », else nothing', () => {
  assert.equal(failedCarrier("Erreur envoi ameex: compte Ameex sans adresse de ramassage", 'Erreur envoi'), 'ameex')
  assert.equal(failedCarrier('Erreur envoi — plus d’actions : rechargez pour envoyer au transporteur', 'Erreur envoi'), '')
  assert.equal(failedCarrier('Envoyé au transporteur', 'Erreur envoi'), '')
  assert.equal(failedCarrier(null, 'Erreur envoi'), '')
})

test('pickCarrier: the default, except when it refuses the account now and another one is fine; a warning never moves it', () => {
  assert.equal(pickCarrier([]), '')
  assert.equal(pickCarrier([{ provider: 'ozon', isDefault: false }, { provider: 'ameex', isDefault: true }]), 'ameex')
  assert.equal(pickCarrier([{ provider: 'ozon', isDefault: false }, { provider: 'ameex', isDefault: true, problem: warn }]), 'ameex')
  assert.equal(pickCarrier([{ provider: 'ozon', isDefault: false }, { provider: 'ameex', isDefault: true, problem: blocked }]), 'ozon')
  // nothing better to offer → the merchant's own choice stays (Sellio re-tests it live before sending)
  assert.equal(pickCarrier([{ provider: 'ozon', isDefault: false, problem: warn }, { provider: 'ameex', isDefault: true, problem: blocked }]), 'ameex')
  assert.equal(pickCarrier([{ provider: 'ameex', isDefault: false, problem: blocked }]), 'ameex')
})

test('every merchant-facing text of the carrier problems is translated (EN, AR, ES)', () => {
  const src = read('../src/lib/carrier-problems.ts') + read('../src/components/integrations/CarrierProblemNotice.tsx')
    + read('../src/components/orders/ShipPanel.tsx') + read('../src/components/integrations/IntegrationsManager.tsx')
  const keys = [...src.matchAll(/tx\((['"])((?:(?!\1).)+)\1/g)].map((m) => m[2].replace(/\\'/g, "'"))
  const mine = ['Ameex refuse les colis de ce compte', '{0} refuse la clé API de votre compte', 'Clé Ameex de test',
    'Connexion Elite incomplète', 'Ville de ramassage introuvable chez Sendit', 'Envoyer plutôt avec {0}', 'Connecté · action requise',
    'Le problème vient du compte {0}, pas de la commande.']
  for (const k of mine) assert.ok(keys.includes(k), `missing tx("${k}")`)
  const fromProblems = [...read('../src/lib/carrier-problems.ts').matchAll(/tx\('([^']+)'/g)].map((m) => m[1])
  assert.ok(fromProblems.length >= 25)
  for (const lang of ['en', 'ar', 'es']) {
    const dict = JSON.parse(read(`../messages/ui/${lang}.json`))
    for (const k of [...fromProblems, ...mine]) {
      assert.ok(dict[k], `${lang}: "${k}"`)
      for (const ph of k.match(/\{\d\}/g) ?? []) assert.ok(dict[k].includes(ph), `${lang}: placeholder ${ph} kept in "${k}"`)
    }
  }
})

test('ShipPanel: the account problem is shown before sending, with a way out, and refreshed after a send', () => {
  const s = read('../src/components/orders/ShipPanel.tsx')
  assert.ok(s.includes('setProvider(pickCarrier(list))'))
  assert.ok(s.includes('<CarrierProblemNotice problem={problem}'))
  assert.ok(s.includes('fetchShipCarriers(tenantId).then(setCarriers)'))
  // never a disabled button because of a known problem: the API tests the account live before refusing
  assert.ok(!/disabled=\{[^}]*problem/.test(s))
})
