'use client'
// One banner listing every billing reason the merchant should act on, with its count and its link
// (technical spec « BillingBanner »). Replaces CapacityBanner when the billing is modular.
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { AlertTriangle, Info } from 'lucide-react'
import { bannerLines, type Banner } from '@/lib/billing'
import { tx } from '@/lib/i18n'
import { fmtDate } from '@/lib/tz'

const COLOR = { danger: 'var(--destructive)', warning: 'var(--warning)', info: 'var(--brand)' } as const

// On Facturation the plan section comes first and says the same: no line about choosing or activating the plan there.
const SAID_ON_BILLING = new Set(['plan_required', 'plan_pending_activation'])

export default function BillingBanner({ banner, activated = false }: { banner: Banner; activated?: boolean }) {
  const onBilling = usePathname() === '/billing'
  const lines = bannerLines(banner, activated).filter((l) => !(onBilling && SAID_ON_BILLING.has(l.reason)))
  if (!lines.length) return null
  const worst = lines.some((l) => l.tone === 'danger') ? 'danger' : lines.some((l) => l.tone === 'warning') ? 'warning' : 'info'
  const Icon = worst === 'info' ? Info : AlertTriangle
  return (
    <div role="status" style={{ margin: '12px 16px 0', padding: '10px 14px', borderRadius: 12, display: 'flex', gap: 10, alignItems: 'flex-start',
      background: `color-mix(in srgb, ${COLOR[worst]} 10%, var(--card))`, border: `1px solid color-mix(in srgb, ${COLOR[worst]} 35%, var(--border))` }}>
      <Icon size={17} color={COLOR[worst]} style={{ flexShrink: 0, marginTop: 2 }} />
      <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: 4, flex: 1 }}>
        {lines.map((l) => (
          <li key={l.reason} style={{ fontSize: 13, color: 'var(--text)', textAlign: 'start' }}>
            <Link href={l.href} style={{ color: 'inherit', textDecoration: 'none' }}>
              <span style={{ fontWeight: 600, color: COLOR[l.tone] }}>{tx(l.text, l.reason === 'subscription_grace' && l.vars[0] ? [fmtDate(String(l.vars[0]))] : l.vars)}</span>
              <span style={{ color: 'var(--text-muted)', marginInlineStart: 6 }}>→</span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  )
}
