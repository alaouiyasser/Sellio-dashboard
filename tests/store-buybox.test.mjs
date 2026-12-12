// Lines under the product page's order buttons (src/lib/store-buybox.ts). Run: npm test
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { buyBoxLines, shortLine } from '../src/lib/store-buybox.ts'

const none = { delivery: false, faq: false }

test('always cash on delivery; nothing else is made up when the merchant wrote nothing', () => {
  assert.deepEqual(buyBoxLines({ delivery_text: null, return_text: null }, { delivery: true, faq: true }), [{ kind: 'cod', text: 'Paiement à la livraison' }])
  assert.deepEqual(buyBoxLines({ delivery_text: '  \n ', return_text: ' ' }, none), [{ kind: 'cod', text: 'Paiement à la livraison' }])
})

test('delivery: the first line of the merchant text, linked to the « Livraison et retours » block when the page has it', () => {
  const s = { delivery_text: '\nLivraison 24-48h partout au Maroc\nFrais selon la ville', return_text: null }
  assert.deepEqual(buyBoxLines(s, { delivery: true, faq: false })[1], { kind: 'delivery', text: 'Livraison 24-48h partout au Maroc', href: '#livraison' })
  assert.deepEqual(buyBoxLines(s, none)[1], { kind: 'delivery', text: 'Livraison 24-48h partout au Maroc' })
})

test('returns: a link to the full policy (delivery block, else FAQ), else its first line', () => {
  const s = { delivery_text: null, return_text: 'Échange sous 7 jours.\nProduit non porté.' }
  assert.deepEqual(buyBoxLines(s, { delivery: true, faq: true })[1], { kind: 'returns', text: 'Retours possibles : voir les conditions', href: '#livraison' })
  assert.deepEqual(buyBoxLines(s, { delivery: false, faq: true })[1], { kind: 'returns', text: 'Retours possibles : voir les conditions', href: '#faq' })
  assert.deepEqual(buyBoxLines(s, none)[1], { kind: 'returns', text: 'Échange sous 7 jours.' })
})

test('shortLine: cut at a word, never mid-word, with an ellipsis', () => {
  assert.equal(shortLine(null), null)
  assert.equal(shortLine('court'), 'court')
  const long = 'Livraison rapide dans toutes les villes du Maroc avec suivi et appel du livreur avant passage'
  const out = shortLine(long, 40)
  assert.ok(out.length <= 40, out)
  assert.ok(out.endsWith('…'))
  assert.ok(long.startsWith(out.slice(0, -1)))
  assert.equal(shortLine('x'.repeat(50), 20), `${'x'.repeat(19)}…`)
})
