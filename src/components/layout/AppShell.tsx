'use client'

// Dashboard shell (docs/REDESIGN.md §2): a 56px top bar (wordmark, global search ⌘K, credits
// pill, bell, avatar) and a 232px left menu: Tableau de bord, Ventes, Clients, Agent IA, Boutique (« Mon site » for
// Essentiel), Argent, Analyse, Connexions, Paramètres. On a phone the menu is a drawer.

import { Fragment, Suspense, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { removePushOnLogout } from '@/lib/merchant-push'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import {
  LayoutGrid, Package, Boxes, Undo2, MessageSquare, BarChart3, Coins, Banknote, Tag, TicketPercent, Store, Star, Bot,
  Truck, UserX, ShoppingBag, Wallet, Settings, Search, Menu, X, LogOut, ShieldCheck, ChevronDown,
  TrendingUp, Users, Sparkles, Radar, Headset, type LucideIcon } from 'lucide-react'
import { API_BASE } from '@/lib/auth-client'
import { adminApi } from '@/lib/admin-api'
import { gateApi, GATE_OK_KEY } from '@/lib/onboarding-gate-api'
import { createClient } from '@/lib/supabase'
import { tx, intlLocale } from '@/lib/i18n'
import { useLang } from './LanguageProvider'
import Wordmark from './Wordmark'
import NotificationBell from './NotificationBell'
import LangSwitcher from './LangSwitcher'
import InstallAppButton from '@/components/pwa/InstallAppButton'
import BillingGate from '@/components/billing/BillingGate'
import { useBilling } from '@/components/billing/useBilling'
import type { Wallets } from '@/lib/billing'
import { useStoreMode } from '@/components/billing/useStoreMode'
import { STORE_MODE_HINT_KEY, visibleInNav } from '@/lib/store-mode'
import AssistantPanel from './AssistantPanel'
import NavProgress from './NavProgress'
import PressFeedback from './PressFeedback'
import { sessionUser } from '@/lib/session-user'

type NavItem = { href: string; icon: LucideIcon; label: string; soon?: boolean; badge?: 'orders' | 'reviews' }

const ICON = { size: 17, strokeWidth: 1.8 } as const

const noSubscribe = () => () => {}

/** Orders that wait for the merchant (menu badge): legacy « à valider » and the manual confirmation statuses. */
const TO_CONFIRM_STATUSES = ['needs_merchant_confirm', 'awaiting_merchant_change', 'awaiting_manual_confirm', 'unreachable', 'postponed', 'awaiting_ai_balance']

export default function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  // A short fade on each new page (globals.css .page-in), replayed without remounting the page.
  const mainRef = useRef<HTMLElement>(null)
  useEffect(() => {
    const el = mainRef.current
    if (!el) return
    el.classList.remove('page-in'); void el.offsetWidth; el.classList.add('page-in')
  }, [pathname])
  const router = useRouter()
  const { t } = useLang()
  const [open, setOpen] = useState(false)
  const [, rerender] = useState(0)
  // Close the drawer when the page changes.
  const [shownPath, setShownPath] = useState(pathname)
  if (shownPath !== pathname) { setShownPath(pathname); setOpen(false) }
  const [toConfirm, setToConfirm] = useState<number | null>(null)
  const [pendingReviews, setPendingReviews] = useState<number | null>(null)
  const [balance, setBalance] = useState<number | null>(null)
  const [days, setDays] = useState<number | null>(null)
  const [company, setCompany] = useState('')
  const [initials, setInitials] = useState('')
  const [founder, setFounder] = useState(false)
  // Modular billing: « Facturation » replaces « Crédits », and the top bar shows the wallets (AI first).
  const { state: billingState, modular } = useBilling(pathname)
  // Flag off again after the launch (rollback) while a prepaid balance is not 0: « Facturation » stays, read only.
  const frozenWallets = billingState?.model === 'legacy' && !!billingState.wallets
  // Essentiel (own YouCan / Shopify / WooCommerce): no Sellio store pages, « Ma boutique » shows the connected store.
  const { mode: storeMode } = useStoreMode(billingState)
  const essentiel = storeMode === 'essentiel'

  // 4 groups (Dec 2026 UX review: 19 flat items, « Ma boutique » was 11th). Daily work first, then the store.
  // Each page is listed once; visibleInNav() drops the ones of the other store mode (lib/store-mode.ts).
  const groups: { title: string | null; items: NavItem[] }[] = ([
    { title: null, items: [
      { href: '/dashboard', icon: LayoutGrid, label: t('nav.dashboard') },
    ] },
    { title: tx('Ventes'), items: [
      { href: '/orders', icon: Package, label: t('nav.orders'), badge: 'orders' },
      { href: '/logs', icon: MessageSquare, label: t('nav.messages') },
      { href: '/returns', icon: Undo2, label: tx('Retours') },
      // Users of the team (roles, permissions) and the phone app « Sellio Team » (20 Dec 2026).
      { href: '/equipe', icon: Headset, label: tx('Équipe') },
    ] },
    { title: tx('Clients'), items: [
      { href: '/clients', icon: Users, label: tx('Analyse clients') },
      { href: '/avis', icon: Star, label: tx('Avis clients'), badge: 'reviews' },
      { href: '/blacklist', icon: UserX, label: tx('Clients bloqués') },
    ] },
    { title: tx('Agent IA'), items: [
      { href: '/agent-ia', icon: Sparkles, label: tx('Agent IA') },
    ] },
    { title: essentiel ? tx('Mon site') : tx('Boutique'), items: [
      { href: '/ma-boutique', icon: Store, label: tx('Ma boutique') },
      { href: '/store', icon: Store, label: t('nav.store') },
      { href: '/stock', icon: Boxes, label: tx('Stock') },
      { href: '/offers', icon: Tag, label: t('nav.offers') },
      { href: '/coupons', icon: TicketPercent, label: tx('Codes promo') },
    ] },
    { title: tx('Argent'), items: [
      { href: '/cash', icon: Banknote, label: tx('Encaissements') },
      { href: '/profit', icon: Coins, label: t('nav.profit') },
      // Frozen balances: « Facturation » shows them and links to the credits.
      modular || frozenWallets ? { href: '/billing', icon: Wallet, label: tx('Facturation') } : { href: '/credits', icon: Wallet, label: t('nav.credits') },
    ] },
    { title: tx('Analyse'), items: [
      { href: '/analytics', icon: BarChart3, label: t('nav.analytics') },
      { href: '/forecast', icon: TrendingUp, label: tx('Prévisions') },
      { href: '/ai-coach', icon: Bot, label: t('nav.aicoach') },
    ] },
    { title: tx('Connexions'), items: [
      { href: '/integrations', icon: ShoppingBag, label: tx('Sites') },
      { href: '/pixels', icon: Radar, label: tx('Pixels') },
      { href: '/livraison', icon: Truck, label: tx('Livraison') },
    ] },
    { title: null, items: [
      { href: '/settings', icon: Settings, label: t('nav.settings') },
    ] },
  ] as { title: string | null; items: NavItem[] }[]).map((g) => ({ ...g, items: g.items.filter((i) => visibleInNav(i.href, storeMode)) }))

  useEffect(() => {
    if (!open) return
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('keydown', esc)
    return () => document.removeEventListener('keydown', esc)
  }, [open])

  // Founder console entry: shown only when the API says so (403 for merchants). The shell stays
  // mounted across pages, so this runs once per visit; a clear "no" is remembered for the tab.
  useEffect(() => {
    let cached: string | null = null
    try { cached = sessionStorage.getItem('sellio_founder') } catch {}
    if (cached === '0') return
    adminApi.me()
      .then(() => { setFounder(true); try { sessionStorage.setItem('sellio_founder', '1') } catch {} })
      .catch((e) => {
        // Only a clear "no" (401/403) is remembered; a network blip retries on the next page.
        if (e?.status === 401 || e?.status === 403) try { sessionStorage.setItem('sellio_founder', '0') } catch {}
      })
  }, [])

  // Blocking steps before the dashboard (API /onboarding/gate): missing WhatsApp / real email → « Complétez
  // votre profil »; Démarrage account not activated by the founder yet → /en-attente (call-first access); quiz account without a delivery company or setup request → /configuration/livraison
  // (Intégrations stays reachable to connect one). « Nothing to do » is remembered for the tab; an API
  // error never blocks the merchant.
  useEffect(() => {
    try { if (sessionStorage.getItem(GATE_OK_KEY) === '1') return } catch {}
    gateApi.gate()
      .then((g) => {
        if (g.needsPhone || g.needsEmail) { window.location.replace('/completer-profil'); return }
        if (g.needsActivation) { window.location.replace('/en-attente'); return }
        if (g.needsCarrier) { if (!pathname.startsWith('/integrations')) window.location.replace('/configuration/livraison'); return }
        try { sessionStorage.setItem(GATE_OK_KEY, '1') } catch {}
      })
      .catch(() => {})
  }, [pathname])

  // Account, credits (balance and ≈ days left) and the "à confirmer" count: on the first page, then at most
  // every 30 s on page changes (it read 5 tables on every click and competed with the page's own data).
  const accountLoadedAt = useRef(0)
  useEffect(() => {
    if (Date.now() - accountLoadedAt.current < 30_000) return
    accountLoadedAt.current = Date.now()
    const supabase = createClient()
    let alive = true, done = false
    ;(async () => {
      const { data: { user } } = await sessionUser(supabase)
      if (!user || !alive) return
      const since = new Date(Date.now() - 14 * 86_400_000).toISOString()
      // Customer reviews waiting for the merchant (Lot C; RLS « select own »). No table yet → no badge.
      void supabase.from('store_reviews').select('id', { count: 'exact', head: true }).eq('tenant_id', user.id).eq('status', 'pending')
        .then(({ count: n, error }) => { if (alive) setPendingReviews(!error && typeof n === 'number' ? n : null) })
      const [{ data: cr }, { data: tn }, { data: spent }, { count }] = await Promise.all([
        supabase.from('credits').select('balance').eq('tenant_id', user.id).maybeSingle(),
        supabase.from('tenants').select('company_name, name').eq('id', user.id).maybeSingle(),
        supabase.from('credit_transactions').select('amount, type').eq('tenant_id', user.id).gte('created_at', since).limit(5000),
        supabase.from('orders').select('id', { count: 'exact', head: true }).eq('tenant_id', user.id).in('status', TO_CONFIRM_STATUSES),
      ])
      if (!alive) return
      const bal = typeof cr?.balance === 'number' ? cr.balance : null
      setBalance(bal)
      // days = balance / average daily spend over the last 14 days; hidden when not computable.
      const rows = (spent ?? []) as { amount: number | string | null; type: string | null }[]
      const total = rows.filter((r) => r.type !== 'recharge').reduce((sum, r) => sum + Math.abs(Number(r.amount) || 0), 0)
      const perDay = total / 14
      setDays(bal !== null && bal > 0 && perDay > 0 ? Math.floor(bal / perDay) : null)
      setToConfirm(typeof count === 'number' ? count : null)
      const name = String(tn?.company_name || tn?.name || '').trim()
      setCompany(name)
      // Phone sign-ups have an internal login address (…@phone.sellioagency.com): use the store name.
      const source = name || (user.email && !user.email.endsWith('@phone.sellioagency.com') ? user.email.split('@')[0] : '')
      const parts = source.split(/[\s._-]+/).filter(Boolean)
      setInitials(((parts[0]?.[0] ?? '') + (parts[1]?.[0] ?? parts[0]?.[1] ?? '')).toUpperCase())
      done = true
    })().catch(() => {})
    // Left before it finished (fast clicks): the next page loads it again instead of waiting 30 s.
    return () => { alive = false; if (!done) accountLoadedAt.current = 0 }
  }, [pathname])

  function isActive(href: string) {
    return pathname === href || pathname.startsWith(href + '/')
  }

  async function logout() {
    const supabase = createClient()
    await removePushOnLogout()   // this phone stops receiving this merchant's notifications (needs the session: before signOut)
    try {
      const { data } = await supabase.auth.getSession()
      const token = data.session?.access_token
      await fetch(`${API_BASE}/api/auth/logout`, {
        method: 'POST',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        credentials: 'include',
      })
    } catch { /* best-effort: the local logout still happens if the API fails */ }
    try { sessionStorage.removeItem('sellio_founder'); sessionStorage.removeItem(GATE_OK_KEY); localStorage.removeItem(STORE_MODE_HINT_KEY) } catch {}
    await supabase.auth.signOut()
    router.push('/login')
  }

  function renderItem(item: NavItem) {
    const Icon = item.icon
    const active = !item.soon && isActive(item.href)
    const base: React.CSSProperties = {
      display: 'flex', alignItems: 'center', gap: 10, height: 36, padding: '0 10px',
      borderRadius: 'var(--radius-control)', fontSize: 13, textDecoration: 'none',
      fontWeight: active ? 600 : 500, color: active ? 'var(--brand)' : 'var(--text)',
    }
    const badge = item.badge === 'orders' && toConfirm ? toConfirm : item.badge === 'reviews' && pendingReviews ? pendingReviews : null
    if (item.soon) return (
      <div key={item.href} aria-disabled style={{ ...base, color: 'var(--text-tertiary)', cursor: 'default' }}>
        <Icon {...ICON} style={{ flexShrink: 0 }} />
        <span style={{ flex: 1, whiteSpace: 'nowrap' }}>{item.label}</span>
        <span style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '.04em', padding: '2px 7px', borderRadius: 'var(--radius-pill)', background: 'var(--separator)', color: 'var(--text-muted)' }}>{tx('Bientôt')}</span>
      </div>
    )
    return (
      <Link key={item.href} href={item.href} className="shell-nav-item" aria-current={active ? 'page' : undefined}
        onClick={() => { setOpen(false); setTimeout(() => rerender((n) => n + 1), 0) }} style={base}>
        <Icon {...ICON} color={active ? 'var(--brand)' : 'var(--text-muted)'} style={{ flexShrink: 0 }} />
        <span style={{ flex: 1, whiteSpace: 'nowrap' }}>{item.label}</span>
        {badge !== null && (
          <span style={{ minWidth: 20, height: 20, padding: '0 6px', borderRadius: 'var(--radius-pill)', fontSize: 11, fontWeight: 700, display: 'grid', placeItems: 'center',
            background: active ? 'var(--brand)' : 'var(--status-pending-bg)', color: active ? '#fff' : 'var(--status-pending-fg)' }}>
            {badge > 99 ? '99+' : badge}
          </span>
        )}
      </Link>
    )
  }

  return (
    <div style={{ minHeight: '100vh', background: 'var(--bg)' }}>
      <Suspense fallback={null}><NavProgress /></Suspense>
      <PressFeedback />
      <TopBar
        onMenu={() => setOpen(true)} balance={modular ? null : balance} days={days} company={company} wallets={modular?.wallets ?? null}
        initials={initials} founder={founder} onLogout={logout}
      />
      <div className="shell-body">
        <div className="shell-overlay" data-open={open} onClick={() => setOpen(false)} />
        <aside className="shell-nav" data-open={open} aria-label={tx('Menu')} style={{
          background: 'var(--sidebar)', borderInlineEnd: '1px solid var(--border)',
          display: 'flex', flexDirection: 'column',
        }}>
          <div className="shell-burger" style={{ height: 'var(--topbar-h)', alignItems: 'center', justifyContent: 'space-between', padding: '0 12px 0 16px', borderBottom: '1px solid var(--separator)', flexShrink: 0 }}>
            <Wordmark size={17} />
            <button onClick={() => setOpen(false)} aria-label={tx('Fermer le menu')} className="shell-icon-btn" style={iconBtn}><X {...ICON} /></button>
          </div>
          <nav style={{ flex: 1, overflowY: 'auto', padding: '12px 10px', display: 'flex', flexDirection: 'column', gap: 2 }}>
            {groups.filter((g) => g.items.length > 0).map((g, gi) => (
              <Fragment key={g.title ?? `group-${gi}`}>
                {!g.title && gi > 0 && <div aria-hidden style={{ height: 14 }} />}
                {g.title && (
                  <div style={{ margin: '16px 10px 6px', fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '.06em', color: 'var(--text-tertiary)' }}>
                    {g.title}
                  </div>
                )}
                {g.items.map(renderItem)}
              </Fragment>
            ))}
            {founder && (
              <Link href="/admin" className="shell-nav-item" style={{ display: 'flex', alignItems: 'center', gap: 10, height: 36, padding: '0 10px', marginTop: 14, borderRadius: 'var(--radius-control)', fontSize: 13, fontWeight: 600, color: 'var(--brand)', textDecoration: 'none', border: '1px dashed var(--border)' }}>
                <ShieldCheck {...ICON} style={{ flexShrink: 0 }} />
                <span>{tx('Console fondateur')}</span>
              </Link>
            )}
          </nav>
          <div className="shell-burger" style={{ padding: '10px 12px 16px', borderTop: '1px solid var(--separator)', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexShrink: 0 }}>
            <LangSwitcher />
            <button onClick={logout} className="shell-icon-btn" style={{ ...iconBtn, width: 'auto', padding: '0 10px', gap: 8, fontSize: 13, color: 'var(--text-muted)' }}>
              <LogOut {...ICON} /> {t('nav.logout')}
            </button>
          </div>
        </aside>
        <main ref={mainRef} className="shell-main"><BillingGate><Suspense fallback={null}>{children}</Suspense></BillingGate></main>
        <Suspense fallback={null}><AssistantPanel /></Suspense>
      </div>
    </div>
  )
}

const iconBtn: React.CSSProperties = {
  width: 34, height: 34, borderRadius: 'var(--radius-control)', border: 'none', background: 'transparent',
  color: 'var(--text)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', flexShrink: 0,
}

function TopBar({ onMenu, balance, days, company, initials, founder, onLogout, wallets }: {
  onMenu: () => void; balance: number | null; days: number | null; company: string; wallets: Wallets | null
  initials: string; founder: boolean; onLogout: () => void
}) {
  const router = useRouter()
  const { t } = useLang()
  const input = useRef<HTMLInputElement>(null)
  const [q, setQ] = useState('')
  const isMac = useSyncExternalStore(noSubscribe, () => /Mac|iPhone|iPad/.test(navigator.userAgent), () => true)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); input.current?.focus(); input.current?.select() }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [])

  // For now the global search opens the Orders search (name, phone, product, city, order or tracking no.).
  function submit(e: React.FormEvent) {
    e.preventDefault()
    const query = q.trim()
    router.push(query ? `/orders?q=${encodeURIComponent(query)}` : '/orders')
    input.current?.blur()
  }

  return (
    <header style={{
      position: 'sticky', top: 0, zIndex: 100, height: 'var(--topbar-h)', background: 'var(--sidebar)',
      borderBottom: '1px solid var(--border)', display: 'flex', alignItems: 'center', gap: 12, padding: '0 16px',
    }}>
      <button onClick={onMenu} aria-label={tx('Ouvrir le menu')} className="shell-burger shell-icon-btn" style={iconBtn}><Menu {...ICON} /></button>
      <Link href="/dashboard" style={{ display: 'inline-flex', alignItems: 'center', textDecoration: 'none', width: 'calc(var(--sidenav-w) - 28px)', flexShrink: 0 }} className="shell-wordmark">
        <Wordmark size={18} />
      </Link>

      <form onSubmit={submit} role="search" className="shell-search" style={{ flex: 1, maxWidth: 520, position: 'relative' }}>
        <Search size={16} strokeWidth={1.8} color="var(--text-tertiary)" style={{ position: 'absolute', insetInlineStart: 11, top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none' }} />
        <input ref={input} value={q} onChange={(e) => setQ(e.target.value)} type="search"
          placeholder={tx('Rechercher une commande, un client, un numéro de suivi')}
          aria-label={tx('Rechercher une commande, un client, un numéro de suivi')}
          style={{
            width: '100%', height: 34, borderRadius: 'var(--radius-control)', border: '1px solid var(--border)',
            background: 'var(--bg)', color: 'var(--text)', fontSize: 13, paddingInlineStart: 34, paddingInlineEnd: 52,
            outline: 'none', boxSizing: 'border-box', transition: 'border-color var(--ease)',
          }} />
        <kbd style={{
          position: 'absolute', insetInlineEnd: 8, top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none',
          fontFamily: 'inherit', fontSize: 11, fontWeight: 600, color: 'var(--text-muted)', padding: '2px 6px',
          borderRadius: 6, border: '1px solid var(--border)', background: 'var(--card)',
        }}>{isMac ? '⌘K' : 'Ctrl K'}</kbd>
      </form>

      <div style={{ flex: 1 }} />

      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <span className="shell-desktop-only"><InstallAppButton /></span>
        {balance !== null && (
          <Link href="/credits" title={t('nav.credits')} style={{
            display: 'inline-flex', alignItems: 'center', gap: 6, height: 30, padding: '0 12px', borderRadius: 'var(--radius-pill)',
            background: 'var(--brand-accent-soft)', border: '1px solid color-mix(in srgb, var(--brand-accent) 60%, transparent)',
            color: 'var(--text)', fontSize: 12.5, fontWeight: 700, textDecoration: 'none', whiteSpace: 'nowrap',
          }}>
            <span style={{ width: 8, height: 8, borderRadius: '50%', background: 'var(--brand-accent)', flexShrink: 0 }} />
            {tx('{0} DH', [balance.toLocaleString(intlLocale())])}
            {days !== null && <span className="shell-desktop-only" style={{ fontWeight: 500, color: 'var(--text-muted)' }}>· {tx('≈ {0} jours', [days])}</span>}
          </Link>
        )}
        {wallets && (
          <Link href="/billing" title={tx('Facturation')} style={{
            display: 'inline-flex', alignItems: 'center', gap: 6, height: 30, padding: '0 12px', borderRadius: 'var(--radius-pill)',
            background: 'var(--brand-accent-soft)', border: '1px solid color-mix(in srgb, var(--brand-accent) 60%, transparent)',
            color: 'var(--text)', fontSize: 12.5, fontWeight: 700, textDecoration: 'none', whiteSpace: 'nowrap',
          }}>
            <span style={{ width: 8, height: 8, borderRadius: '50%', background: 'var(--brand-accent)', flexShrink: 0 }} />
            {tx('{0} confirmations IA', [wallets.aiConfirmationsLeft])}
            <span className="shell-desktop-only" style={{ fontWeight: 500, color: 'var(--text-muted)' }}>· {tx('{0} actions', [wallets.actions.toLocaleString(intlLocale())])}</span>
          </Link>
        )}
        <NotificationBell />
        <AvatarMenu initials={initials} company={company} founder={founder} onLogout={onLogout} />
      </div>
    </header>
  )
}

function AvatarMenu({ initials, company, founder, onLogout }: { initials: string; company: string; founder: boolean; onLogout: () => void }) {
  const { t } = useLang()
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const close = (e: MouseEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false) }
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('mousedown', close); document.addEventListener('keydown', esc)
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', esc) }
  }, [open])

  const row: React.CSSProperties = { display: 'flex', alignItems: 'center', gap: 10, width: '100%', height: 36, padding: '0 12px', border: 'none', background: 'transparent', color: 'var(--text)', fontSize: 13, textDecoration: 'none', cursor: 'pointer', textAlign: 'start' }
  return (
    <div ref={box} style={{ position: 'relative' }}>
      <button onClick={() => setOpen((o) => !o)} aria-label={tx('Mon compte')} aria-expanded={open}
        style={{ display: 'inline-flex', alignItems: 'center', gap: 4, border: 'none', background: 'transparent', padding: 0, cursor: 'pointer', color: 'var(--text-muted)' }}>
        <span style={{ width: 32, height: 32, borderRadius: '50%', background: 'var(--brand)', color: '#fff', fontSize: 12, fontWeight: 700, display: 'grid', placeItems: 'center' }}>
          {initials || <Settings size={15} strokeWidth={1.8} />}
        </span>
        <ChevronDown size={14} strokeWidth={1.8} className="shell-desktop-only" />
      </button>
      {open && (
        <div role="menu" style={{
          position: 'absolute', top: 40, insetInlineEnd: 0, minWidth: 220, zIndex: 120, padding: '6px 0',
          background: 'var(--card)', border: '1px solid var(--border)', borderRadius: 'var(--radius-card)', boxShadow: '0 12px 32px rgba(20,20,26,0.12)',
        }}>
          {company && <div style={{ padding: '6px 12px 10px', fontSize: 13, fontWeight: 600, color: 'var(--text)', borderBottom: '1px solid var(--separator)', marginBottom: 4, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{company}</div>}
          <Link href="/settings" role="menuitem" className="shell-nav-item" style={row} onClick={() => setOpen(false)}><Settings {...ICON} color="var(--text-muted)" /> {t('nav.settings')}</Link>
          {founder && <Link href="/admin" role="menuitem" className="shell-nav-item" style={row} onClick={() => setOpen(false)}><ShieldCheck {...ICON} color="var(--text-muted)" /> {tx('Console fondateur')}</Link>}
          <div className="shell-desktop-only" style={{ padding: '6px 12px' }}><LangSwitcher /></div>
          <button role="menuitem" className="shell-nav-item" style={{ ...row, color: 'var(--destructive)' }} onClick={onLogout}><LogOut {...ICON} /> {t('nav.logout')}</button>
        </div>
      )}
    </div>
  )
}
