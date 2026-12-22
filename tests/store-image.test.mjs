// Store speed: srcset of store images (src/lib/store-image.ts) and the store font stack (src/lib/store-font-stack.ts). Run: npm test
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { VARIANT_WIDTHS, imageSizes, variantSrcSet } from '../src/lib/store-image.ts'
import { STORE_FONT_VARS, storeFontStack } from '../src/lib/store-font-stack.ts'

const URL = 'https://abc.supabase.co/storage/v1/object/public/store-images/7f1c/abc.jpg'

test('srcset: the 3 WebP copies of a store-images file, same naming as the API (<url>.w<width>.webp)', () => {
  assert.deepEqual([...VARIANT_WIDTHS], [400, 800, 1200])
  assert.equal(variantSrcSet(URL), `${URL}.w400.webp 400w, ${URL}.w800.webp 800w, ${URL}.w1200.webp 1200w`)
})

test('srcset: anything else is kept as is (no srcset)', () => {
  for (const u of [null, undefined, '', 'blob:x', '/local.png',
    'https://cdn.example.com/a.jpg',
    'https://abc.supabase.co/storage/v1/object/public/store-reviews/7f1c/a.webp',
    `${URL}.w400.webp`, `${URL}?v=2`, `${URL}#x`, `${URL} 2x`]) {
    assert.equal(variantSrcSet(u), null, String(u))
  }
})

test('sizes: one rule per place on the page', () => {
  for (const s of ['main', 'card', 'thumb', 'banner', 'hero']) assert.ok(imageSizes(s).length > 0, s)
  assert.equal(imageSizes('hero'), '100vw')
  assert.equal(imageSizes('thumb'), '80px')
})

test('font stack: the store font through its variable; Arabic adds Cairo; unknown → Cairo', () => {
  assert.equal(storeFontStack('Poppins', 'fr'), 'var(--sf-font-poppins), system-ui, sans-serif')
  assert.equal(storeFontStack('Playfair Display', 'en'), 'var(--sf-font-playfair), Georgia, serif')
  assert.equal(storeFontStack('Comic Sans', 'fr'), 'var(--sf-font-cairo), system-ui, sans-serif')
  assert.equal(storeFontStack(null, 'fr'), 'var(--sf-font-cairo), system-ui, sans-serif')
  assert.equal(storeFontStack('Poppins', 'ar'), "var(--sf-font-poppins), var(--sf-font-cairo), 'Noto Sans Arabic', 'Segoe UI', Tahoma, system-ui, sans-serif")
  assert.equal(storeFontStack('Cairo', 'ar'), "var(--sf-font-cairo), 'Noto Sans Arabic', 'Segoe UI', Tahoma, system-ui, sans-serif")
  assert.deepEqual(Object.keys(STORE_FONT_VARS), ['Cairo', 'Poppins', 'Playfair Display'])
})

test('Playfair Display is built from files in the repo (next/font/local), not fetched from Google at build', async () => {
  const { readFileSync, statSync } = await import('node:fs')
  const src = readFileSync(new globalThis.URL('../src/components/storefront/fonts.ts', import.meta.url), 'utf8')
  assert.doesNotMatch(src, /Playfair_Display/)
  assert.match(src, /import localFont from 'next\/font\/local'/)
  assert.match(src, /variable: '--sf-font-playfair'/)
  for (const w of ['400', '700']) {
    assert.match(src, new RegExp(`path: './fonts/playfair-display-latin-${w}-normal.woff2', weight: '${w}'`))
    assert.ok(statSync(new globalThis.URL(`../src/components/storefront/fonts/playfair-display-latin-${w}-normal.woff2`, import.meta.url)).size > 10_000)
  }
})
