import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'
import { STORE_HOST_HEADER, storeSlugFromHost } from '@/lib/storefront-host'

const PUBLIC_PREFIXES = ['/login', '/demarrer', '/auth', '/storefront', '/confirm/login', '/confirm/invite']

/** The phone confirmation app « Sellio Confirm » (/confirm): its own login page, and the only place a confirmatrice goes. */
const isConfirmApp = (path: string) => path === '/confirm' || path.startsWith('/confirm/')

// The merchant must only ever see app.sellioagency.com. The old production address redirects there
// (same path and query). Only that exact host: preview deployments (…-git-….vercel.app) stay reachable.
// /api, /webhook and /storefront-api are outside the matcher, so OAuth callbacks (YouCan, Shopify) and
// webhooks keep working on the old address.
const OLD_HOST = 'sellio-dashboard.vercel.app'
const PRIMARY_HOST = (process.env.DASHBOARD_PRIMARY_HOST || 'app.sellioagency.com').trim()

export async function proxy(request: NextRequest) {
  const host = (request.headers.get('host') ?? '').split(':')[0]!.toLowerCase()
  if (host === OLD_HOST && PRIMARY_HOST && PRIMARY_HOST !== OLD_HOST) {
    const url = new URL(request.nextUrl.pathname + request.nextUrl.search, `https://${PRIMARY_HOST}`)
    return NextResponse.redirect(url, 308)
  }

  // <slug>.sellioagency.store → the public store. No auth, no Supabase: buyers have no session.
  const slug = storeSlugFromHost(request.headers.get('host'))
  if (slug) {
    const url = request.nextUrl.clone()
    url.pathname = `/storefront/${slug}${request.nextUrl.pathname === '/' ? '' : request.nextUrl.pathname}`
    const headers = new Headers(request.headers)
    headers.set(STORE_HOST_HEADER, '1')
    return NextResponse.rewrite(url, { request: { headers } })
  }

  // The open signup is closed: every new account starts with the quiz /demarrer (query kept: utm_*, fbclid).
  if (request.nextUrl.pathname === '/signup' || request.nextUrl.pathname.startsWith('/signup/')) {
    const url = request.nextUrl.clone()
    url.pathname = '/demarrer'
    return NextResponse.redirect(url, 308)
  }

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

  return supabaseResponse
}

export const config = {
  // storefront-api: the store pages' POST /s/<slug>/orders (next.config.ts rewrite), on every host.
  matcher: ['/((?!api|webhook|storefront-api|_next/static|_next/image|favicon.ico|manifest.webmanifest|sw.js|confirm-manifest.webmanifest|confirm-sw.js|offline.html|icons/|apple-icon|icon.svg).*)'],
}
