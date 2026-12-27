// /demarrer redesign (25 Dec 2026): welcome screen, animated steps, one-tap reaction, « Votre profil Sellio » from the
// merchant's own answers, « Et maintenant ? » on the waiting screen. Run: npm test
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import * as S from '../src/lib/signup-summary.ts'

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8')
const CARRIERS = [{ slug: 'ozon', name: 'Ozon Express' }, { slug: 'sendit', name: 'Sendit' }]

test('profile: only from the answers, facts of the product, at most 4 points', () => {
  assert.equal(S.signupSummary(null, CARRIERS), null)
  assert.equal(S.signupSummary({ orders_bucket: null }, CARRIERS), null)
  const s = S.signupSummary({ orders_bucket: '16-30', order_source: 'whatsapp', carrier_choice: 'ozon', website: 'shopify', pains: ['carrier_entry'], shop_name: ' Dar Lmesk ' }, CARRIERS)
  assert.equal(s.shop, 'Dar Lmesk')
  assert.deepEqual(s.facts, [{ text: 'Volume', vars: ['16-30'] }, { text: 'Commandes', vars: ['whatsapp'] }, { text: 'Livraison', vars: ['Ozon Express'] }])
  assert.deepEqual(s.points.map((p) => p.text), [
    'Vos clients confirment leur commande sur WhatsApp, en darija, en français ou en arabe',
    'Les commandes confirmées partent chez {0}, sans les ressaisir',
    'Vos commandes {0} arrivent dans Sellio toutes seules',
    'Le colis se crée tout seul chez {0} dès que la commande est confirmée',
  ])
  // a carrier Sellio does not ship with by API: never « sans les ressaisir », never « tout seul »
  const other = S.signupSummary({ orders_bucket: '1-5', carrier_choice: 'autre', carrier_other_name: 'Speedaf', pains: ['carrier_entry'] }, CARRIERS)
  assert.ok(!other.points.some((p) => /ressaisir|tout seul/.test(p.text)))
  assert.deepEqual(other.facts.at(-1), { text: 'Livraison', vars: ['Speedaf'] })
  // no number or promise anywhere in the texts
  for (const p of read('../src/lib/signup-summary.ts').matchAll(/text: '([^']+)'/g)) assert.doesNotMatch(p[1], /\d+ ?%|\d+ (DH|MAD)|garanti/i, p[1])
})

test('page: welcome screen, one key per screen (slide-in), spinner then check on a tap, profile on the last page; pixel events kept', () => {
  const page = read('../src/app/demarrer/page.tsx')
  assert.match(page, /<div key=\{screen\} className="su-step flex flex-1 flex-col">/)
  assert.match(page, /const pick = \(step: number, value: string\) => \{ setPicked/)
  assert.match(page, /<ChoiceEnd active=\{quiz!\.answers\.orders_bucket === b\} saving=\{saving\(1, b\)\} \/>/)
  assert.match(read('../src/app/en-attente/page.tsx'), /\{profile && <ProfileCard summary=\{profile\} \/>\}/)   // the profile moved to the last page
  for (const ev of ['sellioPageView()', 'sellioTrackSerious(', 'sellioTrackQualified(', 'sellioTrackSignup(']) assert.ok(page.includes(ev), ev)
  assert.doesNotMatch(read('../src/app/en-attente/page.tsx'), /Et maintenant|NextSteps|L’appel dure/)   // founder, 27 Dec: the block spoke only of the call
})

test('animations: transform and opacity only, off with prefers-reduced-motion, every new line in Arabic', () => {
  const css = read('../src/app/globals.css')
  assert.match(css, /@media \(prefers-reduced-motion: reduce\) \{ \.su-step, \.su-item, \.su-pop, \.su-float, \.su-ring, \.su-bar \{ animation: none; \} \}/)
  assert.doesNotMatch(css.slice(css.indexOf('@keyframes su-in')), /filter: blur/)
  const ar = JSON.parse(read('../messages/ui/ar.json'))
  const screens = read('../src/components/quiz/SignupScreens.tsx') + read('../src/lib/signup-summary.ts').replace(/text: 'Volume'|text: 'Commandes'|text: 'Livraison'/g, '')
  const keys = [...screens.matchAll(/(?:tx\(|text: )'([^']+)'/g)].map((m) => m[1])
  assert.deepEqual(keys.filter((k) => !(k in ar)), [])
})

test('sign-up styles use plain rgba: older Android browsers drop color-mix() (the build fell back to the full brand colour)', () => {
  const css = read('../src/app/globals.css')
  const su = css.slice(css.indexOf('@keyframes su-in'), css.indexOf('@media (prefers-reduced-motion: reduce) { .su-step'))
  assert.ok(su.includes('.su-glow'))
  assert.doesNotMatch(su, /color-mix\(in/)
})

test('questions: every answer has a generic icon, the one-tap rows all end the same way, the account page does not repeat « Dernière étape »', () => {
  const page = read('../src/app/demarrer/page.tsx')
  for (const m of ['BUCKET_ICON[b]!', 'PAIN_ICON[p]!', 'SOURCE_ICON[v]!', 'WEBSITE_ICON[v]!', 'brand={c.slug}', 'icon={PenLine}', 'icon={CircleHelp}', "sellio={v === 'non'}", "sellio={p === 'no_site'}", "brand={v === 'instagram_dm' || v === 'whatsapp' ? v : undefined}"]) assert.ok(page.includes(m), m)
  assert.match(page, /<ChoiceEnd active=\{initial === 'none'\} saving=\{busy && sent === 'none'\} \/>/)
  assert.doesNotMatch(page, /Dernière étape : créez/)
  assert.ok(JSON.parse(read('../messages/ui/ar.json'))['Créez votre boutique en ligne avec Sellio'])
  assert.equal(JSON.parse(read('../messages/ui/ar.json'))['06 ou 07…'], '06… / 07…')   // read left to right in the number field
})

test('logos and the Sellio S open for visitors who are not signed in (outside the proxy that sends them to /login)', () => {
  const proxy = read('../src/proxy.ts')
  for (const dir of ['carriers/', 'platforms/', 'brand/']) assert.ok(proxy.includes(`|${dir}`), dir)
  assert.ok(readFileSync(new URL('../public/brand/sellio-s.svg', import.meta.url), 'utf8').includes('#1800AD'))
})
