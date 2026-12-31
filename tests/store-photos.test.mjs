// Product photo frames (src/lib/store-photos.ts). Run: npm test
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { imageDisplayOf, photoFrame, smartFit, IMAGE_SHAPE_CHOICES, IMAGE_SHAPES } from '../src/lib/store-photos.ts'

test('image display: missing / junk → auto, whole photo', () => {
  assert.deepEqual(imageDisplayOf(undefined), { shape: 'auto', fill: false })
  assert.deepEqual(imageDisplayOf(null), { shape: 'auto', fill: false })
  assert.deepEqual(imageDisplayOf([]), { shape: 'auto', fill: false })
  assert.deepEqual(imageDisplayOf({ shape: 'circle', fill: 'yes' }), { shape: 'auto', fill: false })
  assert.deepEqual(imageDisplayOf({ shape: 'original', fill: true }), { shape: 'original', fill: true })
})

test('default: the theme frame (square, 4:5 cards on Élégance) with the whole photo', () => {
  const d = imageDisplayOf(undefined)
  assert.deepEqual(photoFrame(d, 'impact', 'card'), { ratio: '1 / 1', fit: 'contain' })
  assert.deepEqual(photoFrame(d, 'elegance', 'card'), { ratio: '4 / 5', fit: 'contain' })
  assert.deepEqual(photoFrame(d, 'elegance', 'main'), { ratio: '1 / 1', fit: 'contain' })
  assert.deepEqual(photoFrame(d, null, 'thumb'), { ratio: '1 / 1', fit: 'contain' })
})

test('chosen shapes; fill crops; original keeps proportions and never crops; thumbs stay square', () => {
  assert.deepEqual(photoFrame({ shape: 'square', fill: false }, 'elegance', 'card'), { ratio: '1 / 1', fit: 'contain' })
  assert.deepEqual(photoFrame({ shape: 'portrait', fill: false }, 'impact', 'main'), { ratio: '3 / 4', fit: 'contain' })
  assert.deepEqual(photoFrame({ shape: 'portrait', fill: true }, 'impact', 'card'), { ratio: '3 / 4', fit: 'cover' })
  // « Originale »: cards keep the theme frame so a grid stays even; the product page keeps the photo's proportions.
  assert.deepEqual(photoFrame({ shape: 'original', fill: true }, 'impact', 'card'), { ratio: '1 / 1', fit: 'cover' })
  assert.deepEqual(photoFrame({ shape: 'original', fill: false }, 'editorial', 'card'), { ratio: '4 / 5', fit: 'contain' })
  assert.deepEqual(photoFrame({ shape: 'original', fill: true }, 'impact', 'main'), { ratio: undefined, fit: 'contain' })
  assert.deepEqual(photoFrame({ shape: 'original', fill: false }, 'impact', 'thumb'), { ratio: '1 / 1', fit: 'contain' })
  assert.deepEqual(photoFrame({ shape: 'auto', fill: true }, 'impact', 'thumb'), { ratio: '1 / 1', fit: 'cover' })
})

test('every shape has a dashboard choice', () => {
  assert.deepEqual(IMAGE_SHAPE_CHOICES.map((c) => c.id), [...IMAGE_SHAPES])
})

test('smart fit: close proportions fill the frame, very different ones stay whole, fill always fills', () => {
  assert.equal(smartFit({ w: 1000, h: 1000 }, '1 / 1', false), 'cover')
  assert.equal(smartFit({ w: 900, h: 1000 }, '1 / 1', false), 'cover')
  assert.equal(smartFit({ w: 800, h: 1000 }, '4 / 5', false), 'cover')
  assert.equal(smartFit({ w: 600, h: 1200 }, '1 / 1', false), 'contain')
  assert.equal(smartFit({ w: 1600, h: 900 }, '4 / 5', false), 'contain')
  assert.equal(smartFit({ w: 1600, h: 900 }, '4 / 5', true), 'cover')
  assert.equal(smartFit(null, '1 / 1', false), 'contain')
})
