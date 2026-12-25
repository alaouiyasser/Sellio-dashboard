import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'
import { STORE_HOST_HEADER, STORE_ROOT_DOMAIN, storeSlugFromHost } from '@/lib/storefront-host'
import { domainRedirectUrl, isCustomDomainHost, resolveStoreHost } from '@/lib/store-domain-host'
import { STORE_LANG_COOKIE, STORE_LANG_COOKIE_MAX_AGE, isStoreLang } from '@/lib/store-i18n'
import { openWhileWaiting, waitsForActivation } from '@/lib/call-first'

/** This login's account is activated (or not gated): skips the call-first read below. */
const OPEN_COOKIE = 'sellio_open'

const PUBLIC_PREFIXES = ['/login', '/demarrer', '/auth', '/storefront', '/confirm/login', '/confirm/invite']

/** The phone confirmation app « Sellio Confirm » (/confirm): its own login page, and the only place a confirmatrice goes. */
const isConfirmApp = (path: string) => path === '/confirm' || path.startsWith('/confirm/')

// The merchant must only ever see app.sellioagency.com. The old production address redirects there
// (same path and query). Only that exact host: preview deployments (…-git-….vercel.app) stay reachable.
// /api, /webhook and /storefront-api are outside the matcher, so OAuth callbacks (YouCan, Shopify) and
// webhooks keep working on the old address.
const OLD_HOST = 'sellio-dashboard.vercel.app'
const PRIMARY_HOST = (process.env.DASHBOARD_PRIMARY_HOST || 'app.sellioagency.com').trim()
const API = (process.env.SELLIO_API_URL || 'https://sellio-production-ccf6.up.railway.app').replace(/\/+$/, '')

/**
 * ?lang=ar|fr|en on a store page (the link of an ad in one language): this page is rendered in that language, and the
 * choice is kept like the switcher's. Returns what to write on the response (nothing without the parameter).
 */
function storeLangFromUrl(request: NextRequest): (res: NextResponse) => NextResponse {
  const lang = isRead(request) ? request.nextUrl.searchParams.get('lang') : null
  if (!isStoreLang(lang)) return (res) => res
  request.cookies.set(STORE_LANG_COOKIE, lang)
  return (res) => { res.cookies.set(STORE_LANG_COOKIE, lang, { path: '/', maxAge: STORE_LANG_COOKIE_MAX_AGE, sameSite: 'lax' }); return res }
}

/** The store pages of `slug`, served on this host (links without the /storefront/<slug> prefix). */
function storeRewrite(request: NextRequest, slug: string) {
  const url = request.nextUrl.clone()
  url.pathname = `/storefront/${slug}${request.nextUrl.pathname === '/' ? '' : request.nextUrl.pathname}`
  const keepLang = storeLangFromUrl(request)
  const headers = new Headers(request.headers)
  headers.set(STORE_HOST_HEADER, '1')
  return keepLang(NextResponse.rewrite(url, { request: { headers } }))
}
const isRead = (request: NextRequest) => request.method === 'GET' || request.method === 'HEAD'

export async function proxy(request: NextRequest) {
  const host = (request.headers.get('host') ?? '').split(':')[0]!.toLowerCase()
  if (host === OLD_HOST && PRIMARY_HOST && PRIMARY_HOST !== OLD_HOST) {
    const url = new URL(request.nextUrl.pathname + request.nextUrl.search, `https://${PRIMARY_HOST}`)
    return NextResponse.redirect(url, 308)
  }

  // <slug>.sellioagency.store → the public store. No auth, no Supabase: buyers have no session.
  // Once the store's own domain is live, its pages move there (308, same path): one address for Google and the ads.
  const slug = storeSlugFromHost(request.headers.get('host'))
  if (slug) {
    if (isRead(request)) {
      const r = await resolveStoreHost(host, API)
      if (r?.domain && r.slug === slug) return NextResponse.redirect(domainRedirectUrl(r.domain, request.nextUrl.pathname, request.nextUrl.search), 308)
    }
    return storeRewrite(request, slug)
  }

  // A merchant's own domain (boutique.ma, www.boutique.ma): the store whose live domain it is (API /store-host).
  if (isCustomDomainHost(host, { primaryHost: PRIMARY_HOST, oldHost: OLD_HOST, storeRoot: STORE_ROOT_DOMAIN })) {
    const r = await resolveStoreHost(host, API)
    if (r) return storeRewrite(request, r.slug)
    return new NextResponse(r === null ? 'Boutique introuvable' : 'Boutique momentanément indisponible, réessayez dans un instant.', {
      status: r === null ? 404 : 503, headers: { 'content-type': 'text/plain; charset=utf-8', ...(r === undefined && { 'retry-after': '30' }) },
    })
  }

  // The open signup is closed: every new account starts with the quiz /demarrer (query kept: utm_*, fbclid).
  if (request.nextUrl.pathname === '/signup' || request.nextUrl.pathname.startsWith('/signup/')) {
    const url = request.nextUrl.clone()
    url.pathname = '/demarrer'
    return NextResponse.redirect(url, 308)
  }

  // The merchant's preview of his store on this host, in the language asked.
  const keepLang = request.nextUrl.pathname.startsWith('/storefront/') ? storeLangFromUrl(request) : (res: NextResponse) => res
  let supabaseResponse = NextResponse.next({ request })

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() { return request.cookies.getAll() },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value)
          )
          supabaseResponse = NextResponse.next({ request })
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          )
        },
      },
    }
  )

  const { data: { user } } = await supabase.auth.getUser()
  const path = request.nextUrl.pathname
  const isPublic = PUBLIC_PREFIXES.some((p) => path.startsWith(p))

  if (!user && !isPublic) {
    return NextResponse.redirect(new URL(isConfirmApp(path) ? '/confirm/login' : '/login', request.url))
  }

  // A confirmatrice's login (app_metadata set by the API, not editable by her) only ever sees the confirmation app.
  const isMember = (user?.app_metadata as { sellio_member?: unknown } | undefined)?.sellio_member === true
  if (user && isMember && (!isConfirmApp(path) || path.startsWith('/confirm/login'))) {
    return NextResponse.redirect(new URL('/confirm', request.url))
  }
  if (user && !isMember && path.startsWith('/confirm/login')) {
    return NextResponse.redirect(new URL('/confirm', request.url))
  }

  if (user && path === '/login') {
    return NextResponse.redirect(new URL('/orders', request.url))
  }

  // Call-first access (founder's rule): nobody sees a dashboard page before the founder has called him and pressed
  // « Activer ». Checked here, on the server, so no page renders first (the shell's client gate stays as a backup).
  // The merchant's own tenant row (RLS « select own »); a read error or no row never locks anyone out.
  // Once open, an account stays open (activation is never taken back): remembered 12 h for this login, so the
  // check costs one read per session, not one per page.
  if (user && !isMember && !openWhileWaiting(path) && request.cookies.get(OPEN_COOKIE)?.value !== user.id) {
    const { data: t, error } = await supabase.from('tenants').select('plan, activated_at').eq('id', user.id).maybeSingle()
    if (!error && waitsForActivation(t)) {
      const res = NextResponse.redirect(new URL('/en-attente', request.url))
      supabaseResponse.cookies.getAll().forEach((c) => res.cookies.set(c))   // keep a refreshed session
      return res
    }
    if (!error && t) supabaseResponse.cookies.set(OPEN_COOKIE, user.id, { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/', maxAge: 12 * 3600 })
  }

  return keepLang(supabaseResponse)
}

export const config = {
  // storefront-api: the store pages' POST /s/<slug>/orders (next.config.ts rewrite), on every host.
  matcher: ['/((?!api|webhook|storefront-api|_next/static|_next/image|favicon.ico|manifest.webmanifest|sw.js|confirm-manifest.webmanifest|confirm-sw.js|offline.html|icons/|apple-icon|icon.svg).*)'],
}
