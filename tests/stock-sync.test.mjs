// Stock sync on the Boutiques page (modular billing): state shown per store, alert texts, latest nightly check,
// panel wired on Shopify / YouCan only, every text in four languages. Run: npm test.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import * as S from '../src/lib/stock-sync.ts'

const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8')

test('state: on when the API turned it on, reconnect when the banner lists the store, else nothing', () => {
  assert.equal(S.stockSyncState('shopify', true, []), 'on')
  assert.equal(S.stockSyncState('shopify', false, ['shopify']), 'reconnect')
  assert.equal(S.stockSyncState('shopify', false, []), 'hidden')
  assert.equal(S.stockSyncState('youcan', false, ['shopify']), 'hidden') // YouCan until its stock calls are verified
  assert.equal(S.stockSyncState('youcan', null, undefined), 'hidden')
})

test('alerts: negative stock or a late update, latest nightly check only', () => {
  assert.deepEqual(S.alertText({ platform_actual: -2 }), { msg: 'Stock négatif : {0}', vars: [-2] })
  assert.deepEqual(S.alertText({ platform_actual: null }), { msg: 'Mise à jour du stock en retard', vars: [] })
  const a = (id, run_date) => ({ id, provider: 'shopify', external_variant_id: String(id), platform_actual: -1, run_date })
  assert.deepEqual(S.latestAlerts([a(1, '2027-01-03'), a(2, '2027-01-04'), a(3, '2027-01-04')]).map((x) => x.id), [2, 3])
  assert.deepEqual(S.latestAlerts([]), [])
  assert.equal(S.latestAlerts(Array.from({ length: 30 }, (_, i) => a(i, '2027-01-04')), 20).length, 20)
})

test('panel only under a connected, enabled Shopify or YouCan store, reconnect through the store’s own approval', () => {
  const m = read('src/components/integrations/IntegrationsManager.tsx')
  assert.match(m, /\(item\.slug === 'shopify' \|\| item\.slug === 'youcan'\) && tenantId && !disabled && \(\s*<StockSyncPanel/)
  const p = read('src/components/integrations/StockSyncPanel.tsx')
  assert.match(p, /startShopifyConnect\(tenantId, shopDomain!, 'integrations'\)/)
  assert.match(p, /if \(!modular\) return null/)
})

test('stock texts exist in en, es and ar with the same placeholders', () => {
  const src = read('src/components/integrations/StockSyncPanel.tsx') + read('src/lib/stock-sync.ts')
  const keys = new Set([...src.matchAll(/tx\(\s*'((?:\\.|[^'])*)'/g)].map((m) => m[1]))
  for (const m of read('src/lib/stock-sync.ts').matchAll(/msg: '([^']+)'/g)) keys.add(m[1])
  assert.ok(keys.size >= 10, String(keys.size))
  const ph = (s) => [...s.matchAll(/\{\d+\}/g)].map((x) => x[0]).sort().join()
  for (const lang of ['en', 'es', 'ar']) {
    const d = JSON.parse(read(`messages/ui/${lang}.json`))
    for (const k of keys) {
      assert.ok(typeof d[k] === 'string' && d[k].trim(), `${lang}: ${k}`)
      assert.equal(ph(d[k]), ph(k), `${lang} placeholders: ${k}`)
    }
  }
})
