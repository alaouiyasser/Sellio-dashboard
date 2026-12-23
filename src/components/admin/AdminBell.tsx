'use client'
// Founder bell, on every console page:
//   • « Inscriptions à activer »: every account waiting for the founder's call (GET /admin/calls), newest first, with
//     its WhatsApp, email and quiz answers and the « Activer » button. A NEW one (not seen in this browser) also opens
//     a popup on whatever console page is open, until the founder closes it. Each signup also sends a push to the
//     founder's phones (API founderNotify).
//   • « Nouveaux leads » from the ops feed, as before.
// Unread = signups not seen yet + leads newer than the last time the panel was opened (this browser).
import { useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { toast } from 'sonner'
import { Bell, Target, UserPlus, X } from 'lucide-react'
import { adminApi, type CallItem, type OpsItem } from '@/lib/admin-api'
import { nextSeen, pendingSignups, unseenSignups, SIGNUPS_SEEN_KEY } from '@/lib/signup-alerts'
import { ago } from '@/components/admin/ui'
import SignupCard, { activateSignup, CALLS_CHANGED_EVENT } from '@/components/admin/SignupCard'

const SEEN_KEY = 'sellio_admin_leads_seen'
/** Popups opened at once at most; more new signups → one popup that sends to « Liste d'appels ». */
const MAX_POPUPS = 3

function readSeenSignups(): Set<string> | null {
  try {
    const raw = localStorage.getItem(SIGNUPS_SEEN_KEY)
    return raw === null ? null : new Set(JSON.parse(raw) as string[])
  } catch { return null }
}
function saveSeenSignups(keys: string[]) {
  try { localStorage.setItem(SIGNUPS_SEEN_KEY, JSON.stringify(keys)) } catch {}
}

export default function AdminBell() {
  const [items, setItems] = useState<OpsItem[]>([])
  const [signups, setSignups] = useState<CallItem[]>([])
  const [unseen, setUnseen] = useState<Set<string>>(new Set())
  const [busy, setBusy] = useState<string | null>(null)
  const [seen, setSeen] = useState<string>(() => {
    try { return typeof window === 'undefined' ? '' : localStorage.getItem(SEEN_KEY) ?? '' } catch { return '' }
  })
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  const popups = useRef(new Set<string>())

  const activate = useCallback(async (it: CallItem, toastId?: string | number) => {
    setBusy(it.key)
    const ok = await activateSignup(it)
    setBusy(null)
    if (ok) {
      if (toastId !== undefined) toast.dismiss(toastId)
      setSignups((s) => s.filter((x) => x.key !== it.key))
    }
  }, [])

  const popup = useCallback((it: CallItem) => {
    if (popups.current.has(it.key)) return
    popups.current.add(it.key)
    toast.custom((id) => (
      <div style={{ width: 340, maxWidth: 'calc(100vw - 32px)', background: 'var(--card)', border: '1px solid var(--border)', borderLeft: '4px solid var(--brand)', borderRadius: 12, padding: '12px 14px', boxShadow: '0 12px 32px rgba(0,0,0,.18)' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 11.5, fontWeight: 700, color: 'var(--brand)', textTransform: 'uppercase', letterSpacing: '.04em' }}>
            <UserPlus size={14} /> Nouvelle inscription
          </span>
          <button type="button" aria-label="Fermer" onClick={() => toast.dismiss(id)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)', display: 'grid', padding: 2 }}><X size={15} /></button>
        </div>
        <SignupCard it={it} busy={false} onActivate={() => void activate(it, id)} onOpen={() => toast.dismiss(id)} />
      </div>
    ), { duration: Infinity, id: `signup-${it.key}`, onDismiss: () => popups.current.delete(it.key) })
  }, [activate])

  const loadSignups = useCallback(() => {
    adminApi.calls().then((q) => {
      const pending = pendingSignups(q.items)
      setSignups(pending)
      // Activated or refused meanwhile (here, on « Liste d'appels » or on another device): its popup closes.
      const still = new Set(pending.map((i) => i.key))
      for (const k of [...popups.current]) if (!still.has(k)) toast.dismiss(`signup-${k}`)
      const prev = readSeenSignups()
      // First time in this browser: the accounts already waiting are on « Liste d'appels », no popup for each.
      if (prev === null) { saveSeenSignups(pending.map((i) => i.key)); setUnseen(new Set()); return }
      const fresh = unseenSignups(pending, prev)
      setUnseen(new Set(fresh.map((i) => i.key)))
      if (fresh.length > MAX_POPUPS) {
        toast(`${fresh.length} nouvelles inscriptions à activer`, {
          id: 'signups-many', duration: Infinity, description: 'Appelez-les depuis la Liste d’appels.',
          action: { label: 'Voir', onClick: () => { window.location.href = '/admin/stores' } },
        })
      } else fresh.forEach(popup)
      saveSeenSignups(nextSeen(prev, pending.map((i) => i.key), fresh.map((i) => i.key)))
    }).catch(() => { /* the bell is a hint only */ })
  }, [popup])

  const loadLeads = useCallback(() => {
    adminApi.opsFeed().then((r) => setItems(r.items.filter((i) => i.kind === 'lead').slice(0, 15))).catch(() => {})
  }, [])

  useEffect(() => {
    loadLeads(); loadSignups()
    const t1 = setInterval(loadLeads, 60_000)
    const t2 = setInterval(loadSignups, 30_000)
    const onFocus = () => { if (document.visibilityState === 'visible') loadSignups() }
    window.addEventListener(CALLS_CHANGED_EVENT, loadSignups)
    document.addEventListener('visibilitychange', onFocus)
    return () => {
      clearInterval(t1); clearInterval(t2)
      window.removeEventListener(CALLS_CHANGED_EVENT, loadSignups)
      document.removeEventListener('visibilitychange', onFocus)
    }
  }, [loadLeads, loadSignups])

  useEffect(() => {
    if (!open) return
    const close = (e: MouseEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false) }
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [open])

  const unreadLeads = items.filter((i) => i.created_at > seen).length
  const unread = unreadLeads + unseen.size

  function toggle() {
    const next = !open
    setOpen(next)
    if (next && items[0]) {
      try { localStorage.setItem(SEEN_KEY, items[0].created_at) } catch {}
      setSeen(items[0].created_at)
    }
    if (next) setUnseen(new Set())
  }

  const head = { padding: '12px 14px', fontSize: 12, fontWeight: 650, color: 'var(--text-muted)', textTransform: 'uppercase' as const, letterSpacing: '.04em', borderBottom: '1px solid var(--border)' }
  return (
    <div ref={box} style={{ position: 'relative' }}>
      <button aria-label="Inscriptions et leads" onClick={toggle} style={{ position: 'relative', background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text)', display: 'grid', padding: 4 }}>
        <Bell size={19} />
        {unread > 0 && (
          <span style={{ position: 'absolute', top: -2, right: -4, minWidth: 17, height: 17, padding: '0 4px', borderRadius: 999, background: 'var(--destructive)', color: '#fff', fontSize: 10.5, fontWeight: 700, display: 'grid', placeItems: 'center' }}>
            {unread > 9 ? '9+' : unread}
          </span>
        )}
      </button>
      {open && (
        <div style={{ position: 'absolute', top: 34, right: 0, left: 'auto', zIndex: 300, width: 340, maxWidth: 'calc(100vw - 24px)', maxHeight: 480, overflowY: 'auto', background: 'var(--card)', border: '1px solid var(--border)', borderRadius: 12, boxShadow: '0 12px 32px rgba(0,0,0,.18)' }}>
          <div style={{ ...head, display: 'flex', justifyContent: 'space-between' }}>
            <span>Inscriptions à activer{signups.length > 0 ? ` (${signups.length})` : ''}</span>
            {signups.length > 0 && <Link href="/admin/stores" onClick={() => setOpen(false)} style={{ color: 'var(--brand)', textDecoration: 'none', textTransform: 'none', letterSpacing: 0 }}>Tout voir</Link>}
          </div>
          {signups.length === 0 ? (
            <div style={{ padding: 16, fontSize: 13, color: 'var(--text-muted)' }}>Aucun compte en attente.</div>
          ) : signups.slice(0, 8).map((it) => (
            <div key={it.key} style={{ padding: '11px 14px', borderBottom: '1px solid var(--border)' }}>
              <div style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 4 }}>Inscrit {ago(it.signupAt ?? it.waitingSince)}</div>
              <SignupCard it={it} compact busy={busy === it.key} onActivate={() => void activate(it)} onOpen={() => setOpen(false)} />
            </div>
          ))}
          <div style={head}>Nouveaux leads</div>
          {items.length === 0 ? (
            <div style={{ padding: 16, fontSize: 13, color: 'var(--text-muted)' }}>Aucun lead pour le moment.</div>
          ) : items.map((i) => (
            <Link key={i.id} href={i.link || '/admin/leads'} onClick={() => setOpen(false)} style={{ display: 'flex', gap: 10, padding: '11px 14px', textDecoration: 'none', borderBottom: '1px solid var(--border)' }}>
              <Target size={16} color="var(--brand)" style={{ flexShrink: 0, marginTop: 2 }} />
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--text)' }}>{i.title}</div>
                {i.body && <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2, whiteSpace: 'pre-line' }}>{i.body}</div>}
                <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 3 }}>{ago(i.created_at)}</div>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  )
}
