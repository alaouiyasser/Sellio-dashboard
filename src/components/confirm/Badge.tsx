/** Small rounded label of the confirmation app (status, customer history, recall time). */
export default function Badge({ tone, children }: { tone: 'brand' | 'muted' | 'warning' | 'danger' | 'success'; children: React.ReactNode }) {
  const cls = { brand: 'bg-brand/10 text-brand', muted: 'bg-muted text-muted-foreground', warning: 'bg-warning/15 text-amber-700 dark:text-amber-300', danger: 'bg-destructive/10 text-destructive', success: 'bg-success/15 text-success' }[tone]
  return <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-medium ${cls}`}>{children}</span>
}
