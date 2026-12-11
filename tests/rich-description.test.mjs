// Rich product descriptions (src/lib/rich-description.ts): whitelist HTML → doc (editor and pastes), the render-side
// check, plain text ⇄ doc. Run: npm test
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  docIsRich, docToEditorHtml, docToPlain, docToTextarea, htmlToDoc, isDescriptionImage, normalizeDoc, plainToDoc, DOC_LIMITS,
} from '../src/lib/rich-description.ts'

const IMG = 'https://abc.supabase.co/storage/v1/object/public/store-images/1b2c3d4e-0000-4000-8000-000000000000/a.webp'

test('editor HTML: paragraphs, headings, bold, lists, images', () => {
  const doc = htmlToDoc(`<h3>Pourquoi</h3><p>Un <b>oud</b> intense</p><ul><li>Tenue 12h</li><li><strong>100 ml</strong></li></ul>
    <figure contenteditable="false"><img src="${IMG}" alt=""></figure><ol><li>Vaporiser</li></ol>`)
  assert.deepEqual(doc, { v: 1, blocks: [
    { t: 'h', c: [{ s: 'Pourquoi' }] },
    { t: 'p', c: [{ s: 'Un ' }, { s: 'oud', b: true }, { s: ' intense' }] },
    { t: 'ul', items: [[{ s: 'Tenue 12h' }], [{ s: '100 ml', b: true }]] },
    { t: 'img', url: IMG },
    { t: 'ol', items: [[{ s: 'Vaporiser' }]] },
  ] })
})

test('malicious HTML: scripts, iframes, handlers, styles, javascript: URLs never survive', () => {
  const evil = [
    '<script>alert(1)</script>',
    '<img src=x onerror=alert(1)>',
    '<p onclick="alert(1)" style="background:url(javascript:alert(1))">Bonjour</p>',
    '<iframe src="https://evil.example"></iframe>',
    '<svg><script>alert(1)</script><circle onload="alert(1)"/></svg>',
    '<a href="javascript:alert(1)">clic</a>',
    '<style>body{display:none}</style>',
    '<img src="javascript:alert(1)">',
    `<img src="https://evil.example/storage/v1/object/public/store-images/x/a.png?onerror=1">`,
    '<object data="x.swf"></object><embed src="x.swf">',
    '<math><mi xlink:href="javascript:alert(1)">x</mi></math>',
    '<noscript><p title="</noscript><img src=x onerror=alert(1)>"></noscript>',
    '<!-- <script>alert(1)</script> -->',
    '<template><img src=x onerror=alert(1)></template>',
    '<p>&lt;script&gt;alert(1)&lt;/script&gt;</p>',
  ].join('')
  const doc = htmlToDoc(evil)
  const json = JSON.stringify(doc)
  // Only the allowed keys exist anywhere in the result.
  const keys = new Set(); JSON.parse(json, (k, v) => { if (k && isNaN(Number(k))) keys.add(k); return v })
  for (const k of keys) assert.ok(['v', 'blocks', 't', 'c', 's', 'b', 'items', 'url'].includes(k), `unexpected key ${k}`)
  for (const b of doc.blocks) assert.ok(['p', 'h', 'ul', 'ol', 'img'].includes(b.t))
  assert.ok(!doc.blocks.some((b) => b.t === 'img'), 'no foreign / javascript image')
  assert.doesNotMatch(json, /onerror=|onclick=|onload=|<iframe|style=|swf|xlink/i)
  // Escaped markup stays visible TEXT (rendered by React as text, never as HTML).
  assert.ok(doc.blocks.some((b) => b.t === 'p' && b.c.some((r) => r.s === '<script>alert(1)</script>')))
  assert.ok(doc.blocks.some((b) => b.t === 'p' && b.c.some((r) => r.s === 'Bonjour')))
  assert.ok(doc.blocks.some((b) => b.t === 'p' && b.c.some((r) => r.s.includes('clic'))))
  // and the editor HTML made from it is escaped
  const html = docToEditorHtml(doc)
  assert.doesNotMatch(html, /<script|<iframe|onerror=|onclick=|javascript:/i)
  assert.match(html, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/)
})

test('render-side check: unknown blocks / keys dropped, images only from store-images over https', () => {
  const d = normalizeDoc({ v: 1, blocks: [
    { t: 'script', c: [{ s: 'x' }] }, { t: 'html', html: '<b>x</b>' },
    { t: 'p', c: [{ s: 'ok', b: true, onclick: 'x', style: 'x' }], style: 'color:red' },
    { t: 'img', url: 'javascript:alert(1)' }, { t: 'img', url: 'https://evil.example/a.png' },
    { t: 'img', url: IMG.replace('https://', 'http://') }, { t: 'img', url: IMG.replace('a.webp', '../x/a.webp') },
    { t: 'img', url: IMG },
  ] })
  assert.deepEqual(d, { v: 1, blocks: [{ t: 'p', c: [{ s: 'ok', b: true }] }, { t: 'img', url: IMG }] })
  for (const bad of [null, undefined, 'text', [], { blocks: 'x' }, { blocks: [] }]) assert.equal(normalizeDoc(bad), null)
  assert.equal(isDescriptionImage(IMG), true)
  assert.equal(isDescriptionImage('http://127.0.0.1:54321/storage/v1/object/public/store-images/t1/a.png'), true)
  const many = normalizeDoc({ blocks: Array.from({ length: 30 }, () => ({ t: 'img', url: IMG })) })
  assert.equal(many.blocks.length, DOC_LIMITS.images)
})

test('plain text ⇄ doc: AI draft / old description become paragraphs and lists; round trip through the editor is stable', () => {
  const text = 'Parfum oriental.\nTrès tenace.\n\n- Oud\n- Musc\n\n1. Vaporiser\n2) Attendre'
  const doc = plainToDoc(text)
  assert.deepEqual(doc.blocks.map((b) => b.t), ['p', 'p', 'ul', 'ol'])
  assert.deepEqual(htmlToDoc(docToEditorHtml(doc)), doc)
  assert.equal(docIsRich(doc), true)
  const plain = plainToDoc('Ligne 1\nLigne 2')
  assert.equal(docIsRich(plain), false)
  assert.equal(docToTextarea(plain), 'Ligne 1\nLigne 2')   // a plain description is saved back exactly as it was
  assert.equal(docToPlain(doc), 'Parfum oriental.\n\nTrès tenace.\n\n- Oud\n- Musc\n\n1. Vaporiser\n2. Attendre')
  assert.equal(docToPlain(plainToDoc(Array.from({ length: 10 }, () => 'a'.repeat(900)).join('\n'))).length, 5000)
  assert.equal(plainToDoc(''), null)
  assert.equal(plainToDoc(null), null)
})

test('pasted Word / Google Docs HTML: bold spans kept, everything else unwrapped', () => {
  const doc = htmlToDoc('<meta charset="utf-8"><b style="font-weight:normal;" id="docs-internal-guid"><p dir="ltr"><span style="font-weight:700;color:red">Gras</span><span> normal</span></p></b>')
  assert.deepEqual(doc, { v: 1, blocks: [{ t: 'p', c: [{ s: 'Gras', b: true }, { s: ' normal' }] }] })
})
