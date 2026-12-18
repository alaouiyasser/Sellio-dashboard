'use client'
// The three founder billing pages, one row of links under the page title.
import Link from 'next/link'
import { usePathname } from 'next/navigation'

const TABS = [
  { href: '/admin/billing', label: 'File d’attente' },
  { href: '/admin/billing/welcome-offers', label: 'Offres de bienvenue' },
  { href: '/admin/billing/settings', label: 'Prix et réglages' },
]

export default function BillingTabs() {
  const pathname = usePathname()
  return (
    <nav style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
      {TABS.map((t) => {
        const on = pathname === t.href
        return (
          <Link key={t.href} href={t.href} style={{
            padding: '7px 13px', borderRadius: 9, fontSize: 13, fontWeight: 600, textDecoration: 'none',
            border: '1px solid var(--border)', color: on ? '#fff' : 'var(--text)', background: on ? 'var(--brand)' : 'var(--card)',
          }}>{t.label}</Link>
        )
      })}
    </nav>
  )
}
