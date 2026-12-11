'use client'
// Founder bell: new leads from the ops feed (every lead also sends a push to the founder's phones, see
// « Agents » to turn push on). Unread = newer than the last time the panel was opened (this browser).
import { useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { Bell, Target } from 'lucide-react'
import { adminApi, type OpsItem } from '@/lib/admin-api'
import { ago } from '@/components/admin/ui'

const SEEN_KEY = 'sellio_admin_leads_seen'

export default function AdminBell() {
  const [items, setItems] = useState<OpsItem[]>([])
  const [seen, setSeen] = useState<string>(() => {
    try { return typeof window === 'undefined' ? '' : localStorage.getItem(SEEN_KEY) ?? '' } catch { return '' }
  })
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null)

  const load = useCallback(() => {
    adminApi.opsFeed().then((r) => setItems(r.items.filter((i) => i.kind === 'lead').slice(0, 15))).catch(() => {})
  }, [])

  useEffect(() => {
    load()
    const t = setInterval(load, 60_000)
    return () => clearInterval(t)
  }, [load])

  useEffect(() => {
    if (!open) return
    const close = (e: MouseEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false) }
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [open])

  const unread = items.filter((i) => i.created_at > seen).length

  function toggle() {
    const next = !open
    setOpen(next)
    if (next && items[0]) {
      try { localStorage.setItem(SEEN_KEY, items[0].created_at) } catch {}
      setSeen(items[0].created_at)
    }
  }

  return (
    <div ref={box} style={{ position: 'relative' }}>
      <button aria-label="Nouveaux leads" onClick={toggle} style={{ position: 'relative', background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text)', display: 'grid', padding: 4 }}>
        <Bell size={19} />
        {unread > 0 && (
          <span style={{ position: 'absolute', top: -2, right: -4, minWidth: 17, height: 17, padding: '0 4px', borderRadius: 999, background: 'var(--destructive)', color: '#fff', fontSize: 10.5, fontWeight: 700, display: 'grid', placeItems: 'center' }}>
            {unread > 9 ? '9+' : unread}
          </span>
        )}
      </button>
      {open && (
        <div style={{ position: 'absolute', top: 34, right: 0, left: 'auto', zIndex: 300, width: 300, maxHeight: 380, overflowY: 'auto', background: 'var(--card)', border: '1px solid var(--border)', borderRadius: 12, boxShadow: '0 12px 32px rgba(0,0,0,.18)' }}>
          <div style={{ padding: '12px 14px', fontSize: 12, fontWeight: 650, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '.04em', borderBottom: '1px solid var(--border)' }}>Nouveaux leads</div>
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
