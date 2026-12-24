// No build may depend on Google Fonts (it failed for that on 24 Dec 2026), and the store fonts stay cheap: one file
// per script, only the weights the stores always had. Run: npm test
import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync, readdirSync } from 'node:fs'

const src = new URL('../src/', import.meta.url)
const read = (f) => readFileSync(new URL(f, src), 'utf8')

test('no file imports next/font/google', () => {
  for (const f of readdirSync(src, { recursive: true }).filter((x) => /\.(tsx?|css)$/.test(x))) {
    assert.doesNotMatch(read(f), /from ['"]next\/font\/google['"]/, f)
  }
})

test('every font file named in the code is in the repo', () => {
  for (const [file, dir] of [['app/layout.tsx', 'app/'], ['components/storefront/fonts.ts', 'components/storefront/'], ['components/storefront/fonts.css', 'components/storefront/']]) {
    const named = [...read(file).matchAll(/'\.\/(fonts\/[^']+\.woff2)'/g)].map((m) => m[1])
    assert.ok(named.length > 0, file)
    for (const f of named) assert.ok(existsSync(new URL(dir + f, src)), `${file}: ${f}`)
  }
})

test('store fonts: each face has its unicode-range; Cairo 400/700/800, Poppins 400/600/800', () => {
  const faces = [...read('components/storefront/fonts.css').matchAll(/@font-face \{([^}]+)\}/g)].map((m) => m[1]).filter((f) => f.includes('url('))
  const weights = (name) => [...new Set(faces.filter((f) => f.includes(`'${name}'`)).map((f) => f.match(/font-weight: (\d+);/)[1]))]
  assert.deepEqual(weights('SF Cairo'), ['400', '700', '800'])
  assert.deepEqual(weights('SF Poppins'), ['400', '600', '800'])
  for (const f of faces) assert.match(f, /unicode-range: U\+/)
  for (const f of faces) assert.equal(f.includes('cairo-arabic'), f.includes('U+0600-06FF'))
})

test('store components name their fonts by variable: no loaded font is called « Cairo » or « Poppins »', () => {
  for (const f of readdirSync(new URL('components/storefront/', src)).filter((x) => x.endsWith('.tsx'))) {
    assert.doesNotMatch(read(`components/storefront/${f}`), /fontFamily:.*'(Cairo|Poppins|Playfair Display)'/, f)
  }
  assert.match(read('components/storefront/kit.tsx'), /x === 'ar' \? "var\(--sf-font-cairo\)/)
})
