import type { ReactNode } from 'react'

/** Page title row inside the shell (22px title, 13px subtitle, optional control on the end side, e.g. the period).
 * The global bar is in AppShell. */
export default function PageHeader({ title, subtitle, end }: { title: string; subtitle?: string; end?: ReactNode }) {
  return (
    <div style={{ padding: '20px 24px 4px', flexShrink: 0, display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
      <div style={{ minWidth: 0 }}>
        <h1 style={{ margin: 0, fontSize: 22, fontWeight: 700, color: 'var(--text)', letterSpacing: '-0.01em', lineHeight: 1.25 }}>{title}</h1>
        {subtitle && <p style={{ margin: '4px 0 0', fontSize: 13, color: 'var(--text-muted)' }}>{subtitle}</p>}
      </div>
      {end}
    </div>
  )
}
