import type { Metadata } from 'next'

// The tab of the signup said « Sellio — Dashboard » (25 Dec 2026): the first page a visitor from an ad sees.
export const metadata: Metadata = { title: 'Créer mon compte — Sellio' }

export default function DemarrerLayout({ children }: { children: React.ReactNode }) {
  return children
}
