// Founder: draft stores put online from the call list page (28 Dec 2026).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8')

test('draft stores: shown on /admin/stores, blocked ones never sent, consequences said before activating', () => {
  assert.match(read('../src/app/admin/stores/page.tsx'), /<DraftStoresCard \/>\s*<StoreImagesCard \/>/)
  const c = read('../src/components/admin/DraftStoresCard.tsx')
  assert.match(c, /filter\(\(d\) => !d\.blocked\)/)
  assert.match(c, /if \(!confirm\(lines\.join/)
  for (const t of ['Aucun produit', 'Attend votre appel', '0 DH maintenant, 0,5 % par commande', 'aucun message n’est envoyé aux marchands']) assert.ok(c.includes(t), t)
  assert.match(read('../src/lib/admin-api.ts'), /\/stores\/drafts\/\$\{encodeURIComponent\(storeId\)\}\/activate/)
})
