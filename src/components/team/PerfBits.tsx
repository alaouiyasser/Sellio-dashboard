'use client'
// Small pieces shared by the two Performance pages: the period switch and a metric tile.
import { tx } from '@/lib/i18n'
import { PERF_PERIODS, type PerfPeriod } from '@/lib/confirm'

export function PeriodSwitch({ value, onChange }: { value: PerfPeriod; onChange: (p: PerfPeriod) => void }) {
  return (
    <div className="flex gap-1 rounded-lg bg-muted p-1" role="tablist">
      {PERF_PERIODS.map((p) => (
        <button key={p.key} type="button" role="tab" aria-selected={value === p.key} onClick={() => onChange(p.key)}
          className={`h-8 rounded-md px-3 text-sm font-medium ${value === p.key ? 'bg-card shadow-sm' : 'text-muted-foreground'}`}>{tx(p.label)}</button>
      ))}
    </div>
  )
}

export function Tile({ label, value, hint, tone }: { label: string; value: string | number; hint?: string; tone?: 'good' | 'bad' }) {
  return (
    <div className="rounded-2xl border border-border bg-card p-4">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className={`mt-1 text-2xl font-bold ${tone === 'good' ? 'text-success' : tone === 'bad' ? 'text-destructive' : ''}`}>{value}</p>
      {hint && <p className="mt-0.5 text-xs text-muted-foreground">{hint}</p>}
    </div>
  )
}

export function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <p className="mb-2 text-sm font-semibold text-muted-foreground">{title}</p>
      <div className="grid grid-cols-2 gap-2 md:grid-cols-4">{children}</div>
    </section>
  )
}
