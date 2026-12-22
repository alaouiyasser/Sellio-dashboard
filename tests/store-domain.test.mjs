// Custom domains of Sellio stores (phase 4): the panel's rules (lib/store-domain.ts), which hosts the proxy asks the API
// about and its cache (lib/store-domain-host.ts), the proxy's routing, and the panel's translations. Run: npm test
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { cleanDomainInput, looksLikeDomain, recordsDone, POLL_MS, POLL_FOR_MS } from '../src/lib/store-domain.ts'
import { _clearHostCache, domainRedirectUrl, isCustomDomainHost, resolveStoreHost } from '../src/lib/store-domain-host.ts'

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8')
const known = { primaryHost: 'app.sellioagency.com', oldHost: 'sellio-dashboard.vercel.app', storeRoot: 'sellioagency.store' }

test('panel input: cleaned like the API, plausible domains only', () => {
  assert.equal(cleanDomainInput(' https://www.Boutique.MA/fr?x=1 '), 'www.boutique.ma')
  assert.equal(cleanDomainInput('boutique.ma.'), 'boutique.ma')
  assert.ok(looksLikeDomain('boutique.ma') && looksLikeDomain('shop.boutique.co.ma'))
  for (const v of ['boutique', 'boutique .ma', '-a.ma', '']) assert.equal(looksLikeDomain(v), false, v)
  assert.deepEqual(recordsDone([{ ok: true }, { ok: false }, { ok: null }]), { done: 1, total: 3 })
  assert.equal(POLL_MS, 30_000)
  assert.equal(POLL_FOR_MS, 20 * 60_000)
})

test('proxy: only a merchant\'s own domain is looked up; the dashboard, Vercel and Sellio hosts never are', () => {
  for (const h of ['boutique.ma', 'www.boutique.ma', 'shop.boutique.co.ma', 'BOUTIQUE.MA:443']) assert.equal(isCustomDomainHost(h, known), true, h)
  for (const h of ['app.sellioagency.com', 'sellio-dashboard.vercel.app', 'sellio-dashboard-git-x-sellio.vercel.app', 'azn.sellioagency.store',
    'sellioagency.store', 'sellioagency.com', 'www.sellioagency.com', 'localhost', 'localhost:3000', 'azn.localhost', '127.0.0.1', '[::1]', '', 'bad_host.ma'])
    assert.equal(isCustomDomainHost(h, known), false, h)
  assert.equal(domainRedirectUrl('boutique.ma', '/products/x', '?utm_source=fb'), 'https://boutique.ma/products/x?utm_source=fb')
})

test('host lookups: cached 60 s when found, 30 s when not, the last good answer when the API fails', async () => {
  _clearHostCache()
  let calls = 0, mode = 'ok'
  const fetchFn = async (url) => {
    calls++
    assert.match(url, /^https:\/\/api\.test\/store-host\?host=boutique\.ma$/)
    if (mode === 'down') throw new Error('network')
    if (mode === '404') return { ok: false, status: 404, json: async () => ({ ok: false }) }
    return { ok: true, status: 200, json: async () => ({ ok: true, slug: 'azn', domain: 'boutique.ma' }) }
  }
  const t0 = 1_000_000
  assert.deepEqual(await resolveStoreHost('Boutique.ma', 'https://api.test', fetchFn, t0), { slug: 'azn', domain: 'boutique.ma' })
  await resolveStoreHost('boutique.ma', 'https://api.test', fetchFn, t0 + 59_000)
  assert.equal(calls, 1)
  mode = 'down'
  assert.deepEqual(await resolveStoreHost('boutique.ma', 'https://api.test', fetchFn, t0 + 61_000), { slug: 'azn', domain: 'boutique.ma' })
  mode = '404'
  assert.equal(await resolveStoreHost('boutique.ma', 'https://api.test', fetchFn, t0 + 62_000), null)
  assert.equal(await resolveStoreHost('boutique.ma', 'https://api.test', fetchFn, t0 + 80_000), null)
  assert.equal(calls, 3)
  _clearHostCache()
  mode = 'down'
  assert.equal(await resolveStoreHost('boutique.ma', 'https://api.test', fetchFn, t0), undefined)
})

test('proxy: the slug address moves to the live domain (308, GET only); a custom host serves its store or a plain 404 / 503', () => {
  const src = read('../src/proxy.ts')
  assert.match(src, /if \(r\?\.domain && r\.slug === slug\) return NextResponse\.redirect\(domainRedirectUrl\(r\.domain, request\.nextUrl\.pathname, request\.nextUrl\.search\), 308\)/)
  assert.match(src, /if \(isRead\(request\)\) \{/)
  assert.match(src, /if \(isCustomDomainHost\(host, \{ primaryHost: PRIMARY_HOST, oldHost: OLD_HOST, storeRoot: STORE_ROOT_DOMAIN \}\)\) \{/)
  assert.match(src, /if \(r\) return storeRewrite\(request, r\.slug\)/)
  assert.match(src, /status: r === null \? 404 : 503/)
  // The custom domain branch comes before any Supabase / dashboard logic.
  assert.ok(src.indexOf('isCustomDomainHost(host') < src.indexOf('createServerClient('))
})

test('canonical links: the live domain when there is one (metadataBase, home, product page, JSON-LD)', () => {
  const sf = read('../src/lib/storefront.ts')
  assert.match(sf, /export const storeOrigin = /)
  const product = read('../src/app/storefront/[slug]/products/[productSlug]/page.tsx')
  assert.match(product, /productJsonLd\(p, `\$\{storeOrigin\(data\.store, STORE_ROOT_DOMAIN\)\}\/products\/\$\{p\.slug\}`\)/)
  assert.match(product, /const url = `\$\{storeOrigin\(data\.store, STORE_ROOT_DOMAIN\)\}\/products\/\$\{p\.slug\}`/)
  assert.match(product, /alternates: \{ canonical: url \}/)
  assert.match(product, /openGraph: \{ title: p\.name, description, url,/)
  assert.match(read('../src/app/storefront/[slug]/layout.tsx'), /metadataBase: new URL\(storeOrigin\(store, STORE_ROOT_DOMAIN\)\)/)
  assert.match(read('../src/app/storefront/[slug]/page.tsx'), /alternates: \{ canonical: '\/' \}/)
})

test('panel: in Ma boutique → Paramètres and in the founder console; every text translated', () => {
  assert.match(read('../src/components/store/StoreWizard.tsx'), /<DomainPanel api=\{storeApi\.domain\} \/>/)
  assert.match(read('../src/app/admin/stores/page.tsx'), /<StoreDomainCard \/>/)
  const panel = read('../src/components/store/DomainPanel.tsx')
  const texts = [...panel.matchAll(/tx\('((?:[^'\\]|\\.)*)'/g)].map((m) => m[1])
    .concat([...panel.matchAll(/^  (?:site|www|verify): '([^']+)'/gm)].map((m) => m[1]))
  assert.ok(texts.length > 25)
  for (const lang of ['ar', 'en', 'es']) {
    const ui = JSON.parse(read(`../messages/ui/${lang}.json`))
    for (const t of texts) assert.ok(ui[t], `${lang}: ${t}`)
  }
})
