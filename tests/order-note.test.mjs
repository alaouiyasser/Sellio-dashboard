// « Note pour le livreur »: optional note of the store's COD form, cleaned like the API (cleanCustomerNote), shown to the
// merchant (order page, orders list, team call screen). Run: npm test
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { ORDER_NOTE_MAX, cleanOrderNote, orderNote } from '../src/lib/order-note.ts'
import { STORE_DICT } from '../src/lib/store-i18n.ts'

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8')

test('the note is optional, one clean line, at most 200 characters', () => {
  assert.equal(ORDER_NOTE_MAX, 200)
  for (const v of [undefined, null, '', '   ', '\n\t', 3]) assert.equal(cleanOrderNote(v), '')
  assert.equal(cleanOrderNote('  Appelez-moi\navant   de venir <b>svp</b>\u200B\u202E '), 'Appelez-moi avant de venir b svp /b')
  assert.equal(cleanOrderNote('عيطو ليا قبل ما تجيو'), 'عيطو ليا قبل ما تجيو')
  assert.equal(cleanOrderNote('Merci 😀🙏 beaucoup ❤️'), 'Merci beaucoup ❤')
  assert.equal(cleanOrderNote('x'.repeat(500)).length, 200)
})

test('checkOrder sends the note only when there is one (cleaned), and never refuses an order for it', () => {
  const lib = read('../src/lib/storefront.ts')
  assert.ok(lib.includes("const note = cleanOrderNote(form.note)"))
  assert.ok(lib.includes("...(note ? { note } : {})"))
  assert.ok(!/field: 'note'/.test(lib))
  assert.ok(read('../src/components/storefront/cart.tsx').includes('checkOrder({ ...v, city: city.text, cityKey: city.key, note }, lines)'))
})

test('the merchant reads the note from the order address (text or object)', () => {
  assert.equal(orderNote({ shipping_address: JSON.stringify({ address: 'a', customer_note: ' Sonnez 2 fois ' }) }), 'Sonnez 2 fois')
  assert.equal(orderNote({ shipping_address: { customer_note: 'Porte bleue' } }), 'Porte bleue')
  for (const a of [null, '', 'texte libre', '{bad', { delivery_note: 'hub' }, { customer_note: 4 }]) assert.equal(orderNote({ shipping_address: a }), '')
})

test('form texts in FR / EN / AR, and the note is shown where the merchant and the team look', () => {
  for (const k of ['Ajouter une note pour le livreur', 'Note pour le livreur', '(facultatif)', 'Ex : appelez-moi avant de venir, je suis là après 18h']) {
    assert.ok(STORE_DICT[k]?.en && STORE_DICT[k]?.ar, k)
  }
  const form = read('../src/components/storefront/cart.tsx')
  assert.ok(form.includes('<CourierNote l={l} value={note} onChange={setNote} />'))
  assert.ok(form.includes('maxLength={ORDER_NOTE_MAX}'))
  assert.ok(read('../src/app/(dashboard)/orders/[id]/page.tsx').includes('const note = orderNote(order)'))
  assert.ok(read('../src/app/(dashboard)/orders/page.tsx').includes('<NoteMark note={orderNote(o)} />'))
  assert.ok(read('../src/components/confirm/CallScreen.tsx').includes('o.customerNote'))
  for (const lang of ['en', 'es', 'ar']) {
    const ui = JSON.parse(read(`../messages/ui/${lang}.json`))
    assert.ok(ui['Note pour le livreur'] && ui['Transmise au transporteur quand Sellio lui envoie la commande'], lang)
  }
})
