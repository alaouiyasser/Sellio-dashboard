import type { Metadata, Viewport } from 'next'

// « Sellio Confirm »: the phone confirmation app, installable on its own (its own manifest, icon name, worker and
// notifications). Merchants and their confirmatrices use it; the PC keeps the full dashboard.
export const metadata: Metadata = {
  title: 'Sellio Confirmation',
  description: 'Confirmez vos commandes depuis votre téléphone',
  manifest: '/confirm-manifest.webmanifest',
  appleWebApp: { capable: true, title: 'Confirmation', statusBarStyle: 'black-translucent' },
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  viewportFit: 'cover',
  themeColor: '#1800AD',
}

export default function ConfirmLayout({ children }: { children: React.ReactNode }) {
  return <div className="min-h-dvh bg-background text-foreground">{children}</div>
}
