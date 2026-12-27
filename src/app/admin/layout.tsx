'use client'
// Founder console — its own shell, reachable only by the founder account (the API answers 403 otherwise).
import { Suspense, useEffect, useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { LayoutDashboard, Store, Receipt, ArrowLeft, ShieldCheck, Lock, Menu, X, Sun, Moon, Calculator, Bot, UserCheck, BrainCircuit, Target, Filter, Headset, Wallet } from 'lucide-react'
import { adminApi, AdminError, ADMIN_ACCESS_LOST_EVENT } from '@/lib/admin-api'
import { createClient } from '@/lib/supabase'
import { accountLabel } from '@/lib/accounts'
import { addAccount, loadAccounts, switchToAccount } from '@/lib/account-switch'
import { useTheme } from '@/components/layout/ThemeProvider'
import { useIsMobile } from '@/hooks/useIsMobile'
import { btn } from '@/components/admin/ui'
import AdminBell from '@/components/admin/AdminBell'
import NavProgress from '@/components/layout/NavProgress'
import PressFeedback from '@/components/layout/PressFeedback'

const NAV = [
  { href: '/admin', label: "Vue d'ensemble", icon: LayoutDashboard },
  { href: '/admin/adam', label: 'Adam', icon: BrainCircuit },
  { href: '/admin/ops', label: 'Agents', icon: Bot },
  { href: '/admin/leads', label: 'Leads', icon: Target },
  { href: '/admin/funnel', label: 'Funnel /demarrer', icon: Filter },
  { href: '/admin/merchants', label: 'Marchands', icon: Store },
  { href: '/admin/stores', label: 'Liste d’appels', icon: UserCheck },
  { href: '/admin/billing', label: 'Facturation', icon: Wallet },
  { href: '/admin/reclamations', label: 'Réclamations', icon: Headset },
  { href: '/admin/economics', label: 'Rentabilité', icon: Calculator },
  { href: '/admin/expenses', label: 'Coûts & dépenses', icon: Receipt },
]

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  const isMobile = useIsMobile()
  const { theme, toggle } = useTheme()
  const [state, setState] = useState<'loading' | 'ok' | 'forbidden' | 'error'>('loading')
  const [open, setOpen] = useState(false)
  /** Hot leads waiting on « Liste d’appels » (GET /admin/calls), shown as a red count in the menu. */
  const [hotCalls, setHotCalls] = useState(0)

  /** Who is signed in when the console is refused (null = nobody): said plainly, with a way back to the founder account. */
  const [who, setWho] = useState<{ label: string; id: string } | null>(null)
  const [others, setOthers] = useState<{ id: string; label: string }[]>([])

  useEffect(() => {
    const check = () => adminApi.me()
      .then(() => setState('ok'))
      .catch((e) => setState(e instanceof AdminError && (e.status === 401 || e.status === 403) ? 'forbidden' : 'error'))
    check()
    // A refused call while the console is open (signed out, or another account opened in another tab): check again,
    // so the page never stays on a list whose buttons all answer « Founder access only ».
    window.addEventListener(ADMIN_ACCESS_LOST_EVENT, check)
    return () => window.removeEventListener(ADMIN_ACCESS_LOST_EVENT, check)
  }, [])

  useEffect(() => {
    if (state !== 'forbidden') return
    createClient().auth.getUser().then(({ data }) => {
      const u = data.user
      setWho(u ? { id: u.id, label: accountLabel(u) } : null)
      setOthers(loadAccounts().filter((a) => a.id !== u?.id && !a.expired).map((a) => ({ id: a.id, label: a.label })))
    }).catch(() => { setWho(null); setOthers([]) })
  }, [state])

  useEffect(() => { setOpen(false) }, [pathname])

  useEffect(() => {
    if (state !== 'ok') return
    const read = () => adminApi.calls().then((q) => setHotCalls(q.counts.hot)).catch(() => { /* the badge is a hint only */ })
    read()
    const id = setInterval(read, 120_000)
    return () => clearInterval(id)
  }, [state, pathname])

  if (state !== 'ok') {
    return (
      <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', background: 'var(--bg)', padding: 24 }}>
        {state === 'loading' ? (
          <div style={{ color: 'var(--text-muted)', fontSize: 13 }}>Vérification de l’accès…</div>
        ) : (
          <div style={{ maxWidth: 380, textAlign: 'center', background: 'var(--card)', border: '1px solid var(--border)', borderRadius: 16, padding: 32 }}>
            <div style={{ width: 48, height: 48, borderRadius: 14, margin: '0 auto 16px', display: 'grid', placeItems: 'center', background: 'color-mix(in srgb, var(--destructive) 12%, transparent)' }}>
              <Lock size={22} color="var(--destructive)" />
            </div>
            <h1 style={{ fontSize: 18, margin: '0 0 8px', color: 'var(--text)' }}>
              {state === 'forbidden' ? 'Accès réservé' : 'Console indisponible'}
            </h1>
            <p style={{ fontSize: 13, color: 'var(--text-muted)', margin: '0 0 20px', lineHeight: 1.6 }}>
              {state === 'forbidden'
                ? (who
                  ? <>Cet espace est réservé à l’équipe Sellio. Compte ouvert sur cet appareil : <strong style={{ color: 'var(--text)' }}>{who.label}</strong>.</>
                  : 'Cet espace est réservé à l’équipe Sellio. Aucun compte n’est ouvert sur cet appareil.')
                : 'Impossible de joindre l’API pour le moment. Réessayez dans un instant.'}
            </p>
            {state === 'forbidden' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 12 }}>
                {others.map((a) => (
                  <button key={a.id} type="button" style={btn('primary')}
                    onClick={() => switchToAccount(a.id, pathname || '/admin').then((r) => { if (r !== 'ok') addAccount() })}>
                    Revenir à « {a.label} »
                  </button>
                ))}
                <button type="button" style={btn(others.length ? 'ghost' : 'primary')} onClick={() => addAccount()}>
                  Se connecter avec le compte fondateur
                </button>
              </div>
            )}
            <Link href="/dashboard" style={{ ...btn('ghost'), textDecoration: 'none' }}><ArrowLeft size={15} /> Retour au dashboard</Link>
          </div>
        )}
      </div>
    )
  }

  const isActive = (href: string) => (href === '/admin' ? pathname === '/admin' : pathname.startsWith(href))
  const showSide = !isMobile || open

  return (
    <div style={{ minHeight: '100vh', background: 'var(--bg)' }}>
      <Suspense fallback={null}><NavProgress /></Suspense>
      <PressFeedback />
      {isMobile && (
        <div style={{ position: 'sticky', top: 0, zIndex: 50, height: 56, display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 16px', background: 'var(--card)', borderBottom: '1px solid var(--border)' }}>
          <button aria-label="Menu" onClick={() => setOpen(true)} style={{ background: 'none', border: 'none', color: 'var(--text)', cursor: 'pointer', display: 'grid' }}><Menu size={20} /></button>
          <span style={{ fontWeight: 750, fontSize: 14, color: 'var(--text)' }}>Sellio <span style={{ color: 'var(--brand)' }}>Console</span></span>
          <AdminBell />
        </div>
      )}

      {isMobile && open && <div onClick={() => setOpen(false)} style={{ position: 'fixed', inset: 0, zIndex: 99, background: 'rgba(0,0,0,.45)' }} />}

      {showSide && (
        <aside style={{ position: 'fixed', top: 0, left: 0, bottom: 0, width: 232, zIndex: 100, background: 'var(--sidebar)', borderRight: '1px solid var(--border)', display: 'flex', flexDirection: 'column' }}>
          <div style={{ padding: '20px 16px', borderBottom: '1px solid var(--border)', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <div style={{ width: 34, height: 34, borderRadius: 9, background: 'var(--brand)', display: 'grid', placeItems: 'center' }}>
                <ShieldCheck size={18} color="#fff" strokeWidth={2.3} />
              </div>
              <div>
                <div style={{ fontSize: 14, fontWeight: 800, color: 'var(--text)' }}>Sellio</div>
                <div style={{ fontSize: 10.5, color: 'var(--text-muted)', fontWeight: 600, letterSpacing: '.06em', textTransform: 'uppercase' }}>Console fondateur</div>
              </div>
            </div>
            {!isMobile && <AdminBell />}
            {isMobile && <button aria-label="Fermer" onClick={() => setOpen(false)} style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', display: 'grid' }}><X size={18} /></button>}
          </div>

          <nav style={{ flex: 1, padding: '12px 8px', display: 'flex', flexDirection: 'column', gap: 2 }}>
            {NAV.map(({ href, label, icon: Icon }) => {
              const on = isActive(href)
              return (
                <Link key={href} href={href} className={on ? undefined : 'admin-nav-item'} style={{
                  display: 'flex', alignItems: 'center', gap: 11, padding: '10px 12px', borderRadius: 10, textDecoration: 'none',
                  background: on ? 'color-mix(in srgb, var(--brand) 12%, transparent)' : 'transparent',
                  color: on ? 'var(--brand)' : 'var(--text)', fontSize: 13.5, fontWeight: on ? 650 : 500,
                }}>
                  <Icon size={18} strokeWidth={2} color={on ? 'var(--brand)' : 'var(--text-muted)'} />{label}
                  {href === '/admin/stores' && hotCalls > 0 && (
                    <span title={`${hotCalls} lead${hotCalls > 1 ? 's' : ''} chaud${hotCalls > 1 ? 's' : ''} à appeler`} style={{
                      marginLeft: 'auto', minWidth: 20, height: 20, padding: '0 6px', borderRadius: 999, display: 'inline-grid', placeItems: 'center',
                      background: 'var(--destructive)', color: '#fff', fontSize: 11, fontWeight: 750,
                    }}>{hotCalls}</span>
                  )}
                </Link>
              )
            })}
          </nav>

          <div style={{ padding: '0 8px 16px', display: 'flex', flexDirection: 'column', gap: 2 }}>
            <button onClick={toggle} className="admin-nav-item" style={{ display: 'flex', alignItems: 'center', gap: 11, padding: '10px 12px', borderRadius: 10, background: 'transparent', border: 'none', cursor: 'pointer', color: 'var(--text)', fontSize: 13.5, fontWeight: 500 }}>
              {theme === 'dark' ? <Sun size={18} color="var(--text-muted)" /> : <Moon size={18} color="var(--text-muted)" />}
              {theme === 'dark' ? 'Thème clair' : 'Thème sombre'}
            </button>
            <Link href="/dashboard" className="admin-nav-item" style={{ display: 'flex', alignItems: 'center', gap: 11, padding: '10px 12px', borderRadius: 10, textDecoration: 'none', color: 'var(--text)', fontSize: 13.5, fontWeight: 500 }}>
              <ArrowLeft size={18} color="var(--text-muted)" /> Dashboard marchand
            </Link>
          </div>
        </aside>
      )}

      <main style={{ marginLeft: isMobile ? 0 : 232, minWidth: 0 }}>
        {children}
      </main>
    </div>
  )
}
