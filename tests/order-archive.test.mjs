// Archive / delete orders with undo: delete rule (same as the API), views, selection helpers, wiring of the orders
// list and detail page, deleted orders left out of every period read, and every new text in en / ar / es.
// Run: npm test  (Node ≥ 22.18 strips the types of src/lib/order-archive.ts).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import * as A from '../src/lib/order-archive.ts'

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8')
const list = read('../src/app/(dashboard)/orders/page.tsx')
const detail = read('../src/app/(dashboard)/orders/[id]/page.tsx')
const actions = read('../src/components/orders/OrderActions.tsx')
const api = read('../src/lib/order-archive-api.ts')
const period = read('../src/lib/period.ts')
const lib = read('../src/lib/order-archive.ts')

test('delete rule: only test, cancelled or blocked orders that never had a parcel at a carrier (same as the API)', () => {
  for (const status of ['canceled', 'cancelled', 'blocked']) assert.equal(A.deleteBlocker({ id: 'a', status }), null, status)
  for (const status of ['delivered', 'returned']) assert.equal(A.deleteBlocker({ id: 'a', status }), 'money')
  for (const status of ['pending', 'sent', 'confirmed', 'in_delivery', 'awaiting_merchant_change', 'needs_merchant_confirm',
    'delivery_issue', 'awaiting_manual_confirm', 'unreachable', 'postponed', '']) {
    assert.equal(A.deleteBlocker({ id: 'a', status }), 'in_progress', status)
  }
  assert.equal(A.deleteBlocker({ id: 'a', status: 'pending', source: 'test' }), null)
  assert.equal(A.deleteBlocker({ id: 'a', status: 'canceled', delivery_tracking_code: 'OZ1' }), 'carrier')
  assert.equal(A.deleteBlocker({ id: 'a', status: 'canceled', tracking_ref: 'R1' }), 'carrier')
  assert.equal(A.deleteBlocker({ id: 'a', status: 'blocked', handed_over_at: '2026-12-01T00:00:00Z' }), 'carrier')
  assert.equal(A.deleteBlocker({ id: 'a', status: 'pending', source: 'test', delivery_tracking_code: 'X' }), 'carrier')
  // Same reasons and wording as sellio/apps/api/src/modules/orders/order-archive.ts.
  assert.deepEqual(Object.keys(A.DELETE_REASON).sort(), ['carrier', 'changed', 'in_progress', 'money', 'not_found'])
  assert.equal(A.UNDO_MS, 8000)
  assert.equal(A.MAX_BULK, 500)
})

test('views: deleted never shown; archived only under « Archivées »; ready only once the SQL ran', () => {
  const rows = [
    { id: '1', archived_at: null, deleted_at: null },
    { id: '2', archived_at: '2026-12-01', deleted_at: null },
    { id: '3', archived_at: null, deleted_at: '2026-12-02' },
    { id: '4', archived_at: '2026-12-01', deleted_at: '2026-12-02' },
    { id: '5' }, // before the SQL: no columns → active
  ]
  assert.deepEqual(A.ordersOfView(rows, 'active').map((o) => o.id), ['1', '5'])
  assert.deepEqual(A.ordersOfView(rows, 'archived').map((o) => o.id), ['2'])
  assert.equal(A.archiveReady(rows[0]), true)
  assert.equal(A.archiveReady(rows[4]), false)
  assert.equal(A.archiveReady({ id: 'x', archived_at: null }), false)
  assert.equal(A.archiveReady(null), false)
})

test('selection helpers: split for delete, local patch, pruning, page box state', () => {
  const rows = [
    { id: 'a', status: 'canceled' }, { id: 'b', status: 'delivered' }, { id: 'c', status: 'blocked' }, { id: 'd', status: 'pending' },
  ]
  const s = A.splitDeletable(rows)
  assert.deepEqual(s.deletable.map((o) => o.id), ['a', 'c'])
  assert.deepEqual(s.kept.map((o) => o.id), ['b', 'd'])
  assert.equal(s.reason, 'money')
  assert.equal(A.splitDeletable([]).reason, null)

  const patched = A.patchRows(rows, ['a', 'zz'], { deleted_at: 'now' })
  assert.equal(patched[0].deleted_at, 'now')
  assert.equal(patched[1].deleted_at, undefined)
  assert.notEqual(patched, rows)
  assert.equal(A.patchRows(rows, [], { deleted_at: 'now' }), rows)

  assert.deepEqual([...A.keepSelected(new Set(['a', 'x']), rows)], ['a'])
  assert.equal(A.pageSelection(new Set(), ['a', 'b']), 'none')
  assert.equal(A.pageSelection(new Set(['a']), ['a', 'b']), 'some')
  assert.equal(A.pageSelection(new Set(['a', 'b', 'q']), ['a', 'b']), 'all')
})

test('orders list: views, selection, bulk bar, confirm before delete only, undo toasts; hidden before the SQL', () => {
  assert.match(list, /const ready = useMemo\(\(\) => orders\.some\(archiveReady\), \[orders\]\)/)
  assert.match(list, /ordersOfView\(orders, 'active'\)/)
  assert.match(list, /ordersOfView\(orders, 'archived'\)/)
  assert.match(list, /\{ready && \(\(\) => \{/) // « Archivées » tab only once ready
  assert.match(list, /\{ready && sel\.size > 0 && \(\s*<BulkBar/)
  assert.match(list, /onDelete=\{\(\) => setConfirmDelete\(true\)\}/) // delete asks first
  assert.match(list, /onArchive=\{bulkArchive\}/)                      // archive does not
  assert.match(list, /archiveWithUndo\(\[\.\.\.sel\], view !== 'archived', applyPatch\)/)
  assert.match(list, /deleteWithUndo\(del\.deletable\.map/)
  // Banners still list archived orders to act on, never deleted ones.
  assert.match(list, /const todo = alerts\.filter\(\(o\) => !isDeleted\(o\)\)/)
  // Counters: deleted orders never counted.
  assert.match(list, /subtitle=\{tx\('\{0\} commandes sur la période', \[notDeleted\.length\]\)\}/)
  // Phone cards keep their checkbox outside the link that opens the order.
  assert.match(list, /selectable=\{ready\} checked=\{sel\.has\(o\.id\)\} onToggle=\{\(\) => toggle\(o\.id\)\}/)
  assert.match(list, /width: 44, height: 44/)
})

test('toasts: « Annuler » for 8 seconds after archive and delete, undo acts on exactly what changed', () => {
  assert.match(actions, /duration: UNDO_MS,\s*action: \{\s*label: tx\('Annuler'\)/)
  assert.match(actions, /archive \? await orderActions\.unarchive\(changed\) : await orderActions\.archive\(changed\)/)
  assert.match(actions, /await orderActions\.restore\(deleted\)/)
  assert.match(actions, /role="alertdialog" aria-modal="true"/)
  assert.match(actions, /cancelRef\.current\?\.focus\(\)/)
  assert.match(actions, /e\.key === 'Escape' && !busy/)
  assert.match(api, /\/api\/order-actions\/\$\{path\}/)
  assert.match(api, /code === 'NOT_READY' \|\| res\.status === 503/)
})

test('order detail: a deleted order is « Introuvable »; actions only once the SQL ran', () => {
  assert.match(detail, /setOrder\(o && !o\.deleted_at \? o : null\)/)
  assert.match(detail, /\{archiveReady\(order\) && \(\s*<OrderArchivePanel/)
  assert.match(detail, /onDeleted=\{\(\) => router\.push\('\/orders'\)\}/)
})

test('period reads (orders list, dashboard home) leave deleted orders out', () => {
  assert.match(period, /out\.push\(\.\.\.\(data \?\? \[\]\)\.filter\(\(r: \{ deleted_at\?: unknown \} \| null\) => !r\?\.deleted_at\)\)/)
  assert.match(period, /if \(!data \|\| data\.length < 1000\) break/) // paging still on the raw page size
})

test('every new text exists in en, ar and es', () => {
  const keys = new Set()
  for (const src of [list, detail, actions, api]) {
    for (const m of src.matchAll(/tx\(\s*(['"])((?:\\.|(?!\1).)*)\1/g)) keys.add(m[2].replace(/\\(.)/g, '$1'))
  }
  for (const m of lib.matchAll(/^\s+\w+: '((?:[^'\\]|\\.)*)',$/gm)) keys.add(m[1])
  for (const k of ['Commande archivée', '{0} commandes archivées', 'Commande désarchivée', '{0} commandes désarchivées',
    'Commande supprimée', '{0} commandes supprimées']) keys.add(k) // passed through plural()
  assert.ok(keys.size > 40)
  for (const lang of ['en', 'ar', 'es']) {
    const d = JSON.parse(read(`../messages/ui/${lang}.json`))
    const missing = [...keys].filter((k) => !d[k])
    assert.deepEqual(missing, [], `${lang} missing`)
  }
})
