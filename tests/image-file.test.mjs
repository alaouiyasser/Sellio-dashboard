// Every photo format can be picked (src/lib/image-file.ts). Run: npm test
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { IMAGE_ACCEPT, isHeicBytes, isHeicName, isPhotoFile } from '../src/lib/image-file.ts'

const ftyp = (major, ...compat) => {
  const brands = [major, '\0\0\0\0', ...compat].join('')
  const size = 8 + brands.length
  const b = new Uint8Array(size)
  b.set([0, 0, 0, size])
  b.set([...('ftyp' + brands)].map((c) => c.charCodeAt(0)), 4)
  return b
}

test('the picker lets the merchant choose AVIF, HEIC, GIF, PNG, WebP and JPEG', () => {
  for (const x of ['image/*', '.avif', '.heic', '.heif', '.webp', '.png', '.jpg', '.gif']) assert.ok(IMAGE_ACCEPT.split(',').includes(x), x)
})

test('a picture is recognised by its type, or by its name when the system gives no type', () => {
  assert.ok(isPhotoFile({ type: 'image/avif', name: 'banner.avif' }))
  assert.ok(isPhotoFile({ type: '', name: 'old money banner photo 2.AVIF' }))
  assert.ok(isPhotoFile({ type: '', name: 'IMG_8185.HEIC' }))
  assert.ok(isPhotoFile({ type: 'image/gif', name: 'x' }))
  assert.equal(isPhotoFile({ type: 'audio/mpeg', name: 'voice.mp3' }), false)
  assert.equal(isPhotoFile({ type: 'application/pdf', name: 'doc.pdf' }), false)
})

test('HEIC is told from AVIF by its first bytes', () => {
  assert.ok(isHeicBytes(ftyp('heic', 'mif1', 'heic')))
  assert.ok(isHeicBytes(ftyp('mif1', 'mif1', 'heic')))
  assert.equal(isHeicBytes(ftyp('avif', 'mif1', 'avif')), false)
  assert.equal(isHeicBytes(ftyp('mif1', 'mif1', 'avif')), false)
  assert.equal(isHeicBytes(new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0])), false)
  assert.ok(isHeicName({ type: 'image/heic', name: 'a' }))
  assert.ok(isHeicName({ type: '', name: 'a.HEIF' }))
  assert.equal(isHeicName({ type: 'image/avif', name: 'a.avif' }), false)
})

test('no photo input keeps a short list of formats: they all use IMAGE_ACCEPT', () => {
  const files = []
  const walk = (d) => { for (const n of readdirSync(d)) { const p = join(d, n); statSync(p).isDirectory() ? walk(p) : /\.tsx$/.test(n) && files.push(p) } }
  walk(new URL('../src', import.meta.url).pathname)
  const short = files.filter((f) => /accept="image\//.test(readFileSync(f, 'utf8')))
  assert.deepEqual(short, [])
})
