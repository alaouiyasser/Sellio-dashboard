'use client'

// « Installer l'app » (founder, 22 Dec 2026): Android shows its own install prompt from one tap; an iPhone has
// none, so three steps with the icons of Safari. Hidden once the app runs from the home screen.
import { useEffect, useState } from 'react'
import { Download, PlusSquare, Share, Smartphone } from 'lucide-react'
import { tx } from '@/lib/i18n'
import { isIos, isStandalone } from '@/lib/confirm'

export type InstallPrompt = Event & { prompt: () => Promise<void> }

export default function InstallCard({ install, onInstalled }: { install: InstallPrompt | null; onInstalled: () => void }) {
  const [show, setShow] = useState<'android' | 'ios' | null>(null)
  useEffect(() => {
    if (isStandalone()) setShow(null)
    else setShow(isIos() ? 'ios' : install ? 'android' : null)
  }, [install])
  if (!show) return null
  if (show === 'android') {
    return (
      <button type="button" onClick={() => { install?.prompt().catch(() => {}); onInstalled() }}
        className="flex w-full items-center gap-3 rounded-2xl border border-brand/30 bg-brand/5 p-4 text-start">
        <Download size={22} className="shrink-0 text-brand" />
        <span><b className="block">{tx('Installer l’app Confirmation sur ce téléphone')}</b><span className="text-sm text-muted-foreground">{tx('Une app à part, seulement pour la confirmation, avec sa propre icône et sa connexion.')}</span></span>
      </button>
    )
  }
  return (
    <section className="rounded-2xl border border-brand/30 bg-brand/5 p-4">
      <p className="flex items-center gap-2 font-semibold"><Smartphone size={18} className="text-brand" />{tx('Installer l’app sur iPhone')}</p>
      <ol className="mt-3 space-y-2 text-sm">
        <li className="flex items-center gap-2"><span className="flex h-6 w-6 items-center justify-center rounded-full bg-brand text-xs font-bold text-brand-foreground">1</span>{tx('Ouvrez cette page dans Safari.')}</li>
        <li className="flex items-center gap-2"><span className="flex h-6 w-6 items-center justify-center rounded-full bg-brand text-xs font-bold text-brand-foreground">2</span>{tx('Touchez Partager')}<Share size={16} className="text-brand" /></li>
        <li className="flex items-center gap-2"><span className="flex h-6 w-6 items-center justify-center rounded-full bg-brand text-xs font-bold text-brand-foreground">3</span>{tx('Puis « Sur l’écran d’accueil »')}<PlusSquare size={16} className="text-brand" /></li>
      </ol>
      <p className="mt-3 text-xs text-muted-foreground">{tx('Ouvrez ensuite Confirmation depuis l’icône : les notifications marchent seulement comme ça sur iPhone.')}</p>
    </section>
  )
}
