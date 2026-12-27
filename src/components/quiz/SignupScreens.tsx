'use client'
// Screens of the signup /demarrer around the questions (Dec 2026): the welcome screen before question 1 and the
// « Votre profil Sellio » card on the account page, built from the merchant's own answers (lib/signup-summary.ts).
// Animations: globals.css .su-* (off with prefers-reduced-motion). Every line is a fact of the product.
import { ArrowRight, Check, Clock, Gift, LayoutDashboard, MessageCircle, PhoneCall, Sparkles, Truck } from 'lucide-react'
import Wordmark from '@/components/layout/Wordmark'
import { primaryBtn } from '@/lib/auth-client'
import { tx } from '@/lib/i18n'
import { BUCKET_LABEL, SOURCE_LABEL } from '@/lib/quiz-labels'
import type { SignupSummary } from '@/lib/signup-summary'

/** sessionStorage key: « Votre profil Sellio » (signupSummary) carried from step 6 to /en-attente, this tab only. */
export const SIGNUP_PROFILE_KEY = 'sellio_signup_profile'
/** URL fragment set by « Commencer » when it is tapped before the page's script runs. */
export const WELCOME_START_HASH = 'commencer'

export function Welcome({ onStart }: { onStart: () => void }) {
  const points = [
    { icon: MessageCircle, text: tx('Vos clients confirment leur commande sur WhatsApp, en darija, en français ou en arabe') },
    { icon: Truck, text: tx('Les commandes confirmées partent chez votre société de livraison, sans les ressaisir') },
    { icon: Gift, text: tx('Inscription gratuite, en 1 minute environ. On vous appelle ensuite pour tout configurer avec vous.') },
  ]
  return (
    <section className="su-step su-glow -mx-5 flex flex-1 flex-col justify-center gap-6 px-5 py-8">
      <div className="flex flex-col items-center gap-4 text-center">
        <div className="su-float rounded-2xl border border-border bg-card px-5 py-4 shadow-sm"><Wordmark size={30} /></div>
        <div>
          <p className="su-item text-sm font-semibold text-brand" style={{ '--i': 0 } as React.CSSProperties}>{tx('Bienvenue sur Sellio')}</p>
          <h1 className="su-item mt-1 text-2xl font-extrabold leading-tight text-foreground" style={{ '--i': 1 } as React.CSSProperties}>
            {tx('Moins d’appels, moins de retours : Sellio confirme vos commandes COD à votre place.')}
          </h1>
        </div>
      </div>
      <ul className="flex flex-col gap-2.5">
        {points.map((p, i) => (
          <li key={p.text} className="su-item flex items-start gap-3 rounded-xl border border-border bg-card/80 p-3 text-sm text-foreground" style={{ '--i': i + 2 } as React.CSSProperties}>
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-brand/10 text-brand"><p.icon className="h-4 w-4" /></span>
            <span className="pt-1">{p.text}</span>
          </li>
        ))}
      </ul>
      {/* On a phone the button stays at the bottom of the screen: in the Instagram / Facebook browser (about 360 × 640 px
          visible) it was below the fold, and the ad's visitors left without seeing it (25 Dec 2026, 12 of 13). */}
      <div className="su-item sticky bottom-0 z-10 -mx-5 flex flex-col gap-2 border-t border-border/60 bg-background/95 px-5 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 backdrop-blur sm:static sm:mx-0 sm:border-0 sm:bg-transparent sm:p-0 sm:backdrop-blur-none" style={{ '--i': 2 } as React.CSSProperties}>
        {/* A link, so a tap made before the page's script is ready still counts (#commencer, read by /demarrer). */}
        <a href={`#${WELCOME_START_HASH}`} onClick={(e) => { e.preventDefault(); onStart() }} className={`${primaryBtn} py-3.5 text-base`}>
          {tx('Commencer')} <ArrowRight className="h-4 w-4 rtl:rotate-180" />
        </a>
        <p className="flex items-center justify-center gap-1.5 text-xs text-muted-foreground">
          <Clock className="h-3.5 w-3.5" /> {tx('Quelques questions rapides pour voir si Sellio est fait pour votre boutique.')}
        </p>
      </div>
    </section>
  )
}

export function ProfileCard({ summary }: { summary: SignupSummary }) {
  const fact = (f: SignupSummary['facts'][number]) => {
    const v = f.vars?.[0] ?? ''
    if (f.text === 'Volume') return { label: tx('Commandes par jour'), value: tx(BUCKET_LABEL[v] ?? v) }
    if (f.text === 'Commandes') return { label: tx('Elles arrivent par'), value: tx(SOURCE_LABEL[v] ?? v) }
    return { label: tx('Livraison'), value: v }
  }
  return (
    <section className="su-item overflow-hidden rounded-2xl border border-brand/25 bg-card" style={{ '--i': 1 } as React.CSSProperties}>
      <div className="flex items-center gap-2 bg-brand px-4 py-2.5 text-sm font-semibold text-brand-foreground">
        <Sparkles className="h-4 w-4" /> {summary.shop ? tx('Le profil Sellio de {0}', [summary.shop]) : tx('Votre profil Sellio')}
      </div>
      <dl className="grid grid-cols-2 gap-x-4 gap-y-2.5 px-4 pt-3 text-sm">
        {summary.facts.map((f) => { const x = fact(f); return (
          <div key={f.text} className="flex min-w-0 flex-col">
            <dt className="text-xs text-muted-foreground">{x.label}</dt><dd className="font-semibold text-foreground">{x.value}</dd>
          </div>
        ) })}
      </dl>
      <ul className="flex flex-col gap-2 px-4 pb-4 pt-3">
        {summary.points.map((p, i) => (
          <li key={p.text} className="su-item flex items-start gap-2 text-sm text-foreground/90" style={{ '--i': i + 2 } as React.CSSProperties}>
            <Check className="su-pop mt-0.5 h-4 w-4 shrink-0 text-brand" /> <span>{tx(p.text, p.vars)}</span>
          </li>
        ))}
      </ul>
    </section>
  )
}

/** The waiting screen's « Et maintenant ? »: what happens after the signup, in order. */
/** channel: what the merchant chose on the waiting screen (null = nothing chosen yet). */
export function NextSteps({ channel }: { channel: 'whatsapp' | 'appel' | null }) {
  const steps = [
    channel === 'whatsapp' ? { icon: MessageCircle, text: tx('L’équipe Sellio vous écrit sur WhatsApp dans les 24 heures.') }
      : channel === 'appel' ? { icon: PhoneCall, text: tx('L’équipe Sellio vous appelle dans les 24 heures.') }
      : { icon: PhoneCall, text: tx('L’équipe Sellio vous contacte dans les 24 heures.') },
    { icon: Truck, text: channel === 'appel' ? tx('Pendant l’appel, on ouvre votre dashboard et on connecte votre société de livraison ensemble.') : tx('Ensemble, on ouvre votre dashboard et on connecte votre société de livraison.') },
    { icon: LayoutDashboard, text: tx('Vous suivez ensuite toutes vos commandes dans votre dashboard Sellio.') },
  ]
  return (
    <ol className="flex flex-col gap-2.5">
      {steps.map((s, i) => (
        <li key={s.text} className="su-item flex items-start gap-3 text-sm text-foreground" style={{ '--i': i + 2 } as React.CSSProperties}>
          <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-brand/10 text-xs font-bold text-brand">{i + 1}</span>
          <span className="pt-1">{s.text}</span>
        </li>
      ))}
    </ol>
  )
}
