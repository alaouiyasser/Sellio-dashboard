'use client'
// Top bar avatar → account menu, like Gmail: the current account (name, login, « Gérer mon compte »), the other
// accounts of this device (one tap to switch), « Ajouter un compte », « Se déconnecter ».
// Switching swaps the whole session and reloads the page (lib/account-switch.ts): one account's data never shows
// under another.
import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { toast } from 'sonner'
import { Compass, Settings, ShieldCheck, LogOut, UserPlus, ChevronDown, Loader2, X, RotateCw } from 'lucide-react'
import { tx } from '@/lib/i18n'
import { useLang } from './LanguageProvider'
import LangSwitcher from './LangSwitcher'
import { displayIdentifier, initialsOf, otherAccounts, type SavedAccount } from '@/lib/accounts'
import { GUIDE_EVENT } from '@/lib/guide'
import { addAccount, forgetAccount, logoutAll, logoutCurrent, switchToAccount } from '@/lib/account-switch'

const ICON = { size: 17, strokeWidth: 1.8 } as const

export type CurrentAccount = { id: string; label: string; email: string; avatarUrl: string | null }

export function Avatar({ label, url, size = 32 }: { label: string; url: string | null; size?: number }) {
  const [broken, setBroken] = useState(false)
  const initials = initialsOf(label)
  if (url && !broken) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={url} alt="" width={size} height={size} referrerPolicy="no-referrer" onError={() => setBroken(true)}
      style={{ width: size, height: size, borderRadius: '50%', objectFit: 'cover', flexShrink: 0, display: 'block' }} />
  }
  return (
    <span aria-hidden style={{ width: size, height: size, borderRadius: '50%', background: 'var(--brand)', color: '#fff', fontSize: Math.round(size * 0.38), fontWeight: 700, display: 'grid', placeItems: 'center', flexShrink: 0 }}>
      {initials || <Settings size={Math.round(size * 0.47)} strokeWidth={1.8} />}
    </span>
  )
}

export default function AccountMenu({ current, accounts, founder, onAccountsChange }: {
  current: CurrentAccount | null; accounts: SavedAccount[]; founder: boolean; onAccountsChange: (a: SavedAccount[]) => void
}) {
  const { t } = useLang()
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState<string | null>(null)
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const close = (e: MouseEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false) }
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('mousedown', close); document.addEventListener('keydown', esc)
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', esc) }
  }, [open])

  const others = otherAccounts(accounts, current?.id ?? null)

  async function run(key: string, fn: () => Promise<unknown>) {
    if (busy) return
    setBusy(key)
    try { await fn() } catch { toast.error(tx('Erreur, réessayez')); setBusy(null) }
  }

  async function open_(a: SavedAccount) {
    if (a.expired || !a.session) { await run(a.id, () => addAccount(a.email)); return }
    await run(a.id, async () => {
      const r = await switchToAccount(a.id)
      if (r !== 'ok') {
        setBusy(null)
        onAccountsChange(accounts.map((x) => (x.id === a.id ? { ...x, expired: true, session: null } : x)))
        toast.error(tx('La session de {0} a expiré : reconnectez-vous.', [a.label]))
      }
    })
  }

  async function forget(a: SavedAccount) {
    if (busy) return
    setBusy(`x-${a.id}`)
    try { onAccountsChange(await forgetAccount(a.id)); toast.success(tx('Compte retiré de cet appareil')) }
    finally { setBusy(null) }
  }

  const row: React.CSSProperties = { display: 'flex', alignItems: 'center', gap: 10, width: '100%', minHeight: 38, padding: '0 14px', border: 'none', background: 'transparent', color: 'var(--text)', fontSize: 13, textDecoration: 'none', cursor: 'pointer', textAlign: 'start' }
  const label = current?.label ?? ''

  return (
    <div ref={box} style={{ position: 'relative' }}>
      <button onClick={() => setOpen((o) => !o)} aria-label={tx('Mon compte')} aria-expanded={open} aria-haspopup="menu"
        style={{ display: 'inline-flex', alignItems: 'center', gap: 4, border: 'none', background: 'transparent', padding: 0, cursor: 'pointer', color: 'var(--text-muted)' }}>
        <Avatar label={label} url={current?.avatarUrl ?? null} />
        <ChevronDown size={14} strokeWidth={1.8} className="shell-desktop-only" />
      </button>
      {open && (
        <div role="menu" style={{
          position: 'absolute', top: 40, insetInlineEnd: 0, width: 300, maxWidth: 'calc(100vw - 24px)', zIndex: 120, padding: '6px 0',
          background: 'var(--card)', border: '1px solid var(--border)', borderRadius: 'var(--radius-card)', boxShadow: '0 12px 32px rgba(20,20,26,0.14)',
        }}>
          {current && (
            <div style={{ padding: '10px 14px 12px', display: 'flex', alignItems: 'center', gap: 12, borderBottom: '1px solid var(--separator)' }}>
              <Avatar label={label} url={current.avatarUrl} size={42} />
              <div style={{ minWidth: 0, flex: 1 }}>
                <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--text)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{label}</div>
                <div dir="ltr" style={{ fontSize: 12, color: 'var(--text-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', textAlign: 'start' }}>{displayIdentifier(current.email)}</div>
                <Link href="/settings?tab=account" onClick={() => setOpen(false)} style={{ display: 'inline-block', marginTop: 6, fontSize: 12, fontWeight: 600, color: 'var(--brand)', textDecoration: 'none' }}>
                  {tx('Gérer mon compte')}
                </Link>
              </div>
            </div>
          )}

          {others.length > 0 && (
            <div style={{ padding: '6px 0', borderBottom: '1px solid var(--separator)' }}>
              <div style={{ padding: '4px 14px 6px', fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '.06em', color: 'var(--text-tertiary)' }}>{tx('Changer de compte')}</div>
              {others.map((a) => (
                <div key={a.id} style={{ display: 'flex', alignItems: 'center' }}>
                  <button role="menuitem" className="shell-nav-item" disabled={!!busy} onClick={() => open_(a)} style={{ ...row, flex: 1, minWidth: 0, padding: '6px 4px 6px 14px', opacity: busy && busy !== a.id ? 0.6 : 1 }}>
                    <Avatar label={a.label} url={a.avatarUrl} size={30} />
                    <span style={{ minWidth: 0, flex: 1 }}>
                      <span style={{ display: 'block', fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{a.label}</span>
                      <span dir="ltr" style={{ display: 'block', fontSize: 11.5, color: 'var(--text-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', textAlign: 'start' }}>
                        {a.expired || !a.session ? tx('Session expirée · reconnectez-vous') : displayIdentifier(a.email)}
                      </span>
                    </span>
                    {busy === a.id ? <Loader2 size={15} className="animate-spin" color="var(--brand)" />
                      : (a.expired || !a.session) ? <RotateCw size={14} color="var(--text-muted)" aria-hidden /> : null}
                  </button>
                  <button type="button" aria-label={tx('Retirer {0} de cet appareil', [a.label])} title={tx('Retirer de cet appareil')} disabled={!!busy} onClick={() => forget(a)}
                    className="shell-nav-item" style={{ width: 32, height: 32, marginInlineEnd: 8, borderRadius: 8, border: 'none', background: 'transparent', color: 'var(--text-tertiary)', cursor: 'pointer', display: 'grid', placeItems: 'center', flexShrink: 0 }}>
                    {busy === `x-${a.id}` ? <Loader2 size={13} className="animate-spin" /> : <X size={14} strokeWidth={2} />}
                  </button>
                </div>
              ))}
            </div>
          )}

          <div style={{ padding: '4px 0' }}>
            <button role="menuitem" className="shell-nav-item" style={row} disabled={!!busy} onClick={() => run('add', () => addAccount())}>
              {busy === 'add' ? <Loader2 size={17} className="animate-spin" /> : <UserPlus {...ICON} color="var(--text-muted)" />} {tx('Ajouter un compte')}
            </button>
            <Link href="/settings" role="menuitem" className="shell-nav-item" style={row} onClick={() => setOpen(false)}><Settings {...ICON} color="var(--text-muted)" /> {t('nav.settings')}</Link>
            <button role="menuitem" className="shell-nav-item" style={row} onClick={() => { setOpen(false); window.dispatchEvent(new Event(GUIDE_EVENT)) }}><Compass {...ICON} color="var(--text-muted)" /> {tx('Revoir la visite guidée')}</button>
            {founder && <Link href="/admin" role="menuitem" className="shell-nav-item" style={row} onClick={() => setOpen(false)}><ShieldCheck {...ICON} color="var(--text-muted)" /> {tx('Console fondateur')}</Link>}
            <div className="shell-desktop-only" style={{ padding: '6px 14px' }}><LangSwitcher /></div>
          </div>

          <div style={{ borderTop: '1px solid var(--separator)', padding: '4px 0 2px' }}>
            <button role="menuitem" className="shell-nav-item" style={{ ...row, color: 'var(--destructive)' }} disabled={!!busy} onClick={() => run('out', logoutCurrent)}>
              {busy === 'out' ? <Loader2 size={17} className="animate-spin" /> : <LogOut {...ICON} />}
              {others.length > 0 ? tx('Se déconnecter de {0}', [label || tx('ce compte')]) : t('nav.logout')}
            </button>
            {others.length > 0 && (
              <button role="menuitem" className="shell-nav-item" style={{ ...row, color: 'var(--text-muted)' }} disabled={!!busy} onClick={() => run('all', logoutAll)}>
                {busy === 'all' ? <Loader2 size={17} className="animate-spin" /> : <LogOut {...ICON} />} {tx('Se déconnecter de tous les comptes')}
              </button>
            )}
          </div>
          <div style={{ padding: '6px 14px 4px', fontSize: 11, color: 'var(--text-tertiary)', lineHeight: 1.5 }}>
            {tx('Vous restez connecté sur cet appareil jusqu’à ce que vous vous déconnectiez.')}
          </div>
        </div>
      )}
    </div>
  )
}
