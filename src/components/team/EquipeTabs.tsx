'use client'
// « Équipe » has two branches (founder, 20 Dec 2026): the users and their roles, and the performance of the whole
// team and of each user alone.
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { BarChart3, Users } from 'lucide-react'
import { tx } from '@/lib/i18n'

export default function EquipeTabs() {
  const path = usePathname() ?? ''
  const perf = path.startsWith('/equipe/performance')
  const item = (on: boolean) => `inline-flex h-10 items-center gap-2 rounded-lg px-4 text-sm font-semibold ${on ? 'bg-card shadow-sm' : 'text-muted-foreground'}`
  return (
    <nav className="mx-auto flex max-w-4xl px-4 pt-3 md:px-6" aria-label={tx('Équipe')}>
      <div className="flex gap-1 rounded-xl bg-muted p-1">
        <Link href="/equipe" className={item(!perf)} aria-current={!perf ? 'page' : undefined}><Users size={16} />{tx('Utilisateurs')}</Link>
        <Link href="/equipe/performance" className={item(perf)} aria-current={perf ? 'page' : undefined}><BarChart3 size={16} />{tx('Performance')}</Link>
      </div>
    </nav>
  )
}
