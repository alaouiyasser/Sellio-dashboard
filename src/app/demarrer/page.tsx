'use client'
// Signup = qualification quiz (FR / AR). One question per screen; the API validates every answer and keeps the
// session in an httpOnly cookie. « 0 commande » goes on (founder's call list, called last), « pas de société de
// livraison » → stop without lock; an old lock still shows its date until it expires. Passed → account: Google (main button) or email + 6-digit code + password.
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import { toast } from 'sonner'
import { ArrowLeft, ArrowRight, Check, ExternalLink, Loader2, Mail, MessageCircle, RotateCcw } from 'lucide-react'
import { createClient } from '@/lib/supabase'
import { inputCls, primaryBtn } from '@/lib/auth-client'
import { PasswordField } from '@/components/auth/PasswordField'
import { useLang } from '@/components/layout/LanguageProvider'
import Wordmark from '@/components/layout/Wordmark'
import { tx, intlLocale } from '@/lib/i18n'
import { sellioPageView, sellioSignupMeta, sellioTrackQualified, sellioTrackSignup } from '@/lib/sellio-pixel'
import {
  ORDER_BUCKETS, ORDER_SOURCES, PAINS, WEBSITES, QuizApiError, attributionFromUrl, isMoroccanMobile, localPhone, quizApi, visibleSteps,
  type QuizCarrier, type QuizState,
} from '@/lib/quiz-api'
import { BUCKET_LABEL, PAIN_LABEL, SOURCE_LABEL, WEBSITE_LABEL } from '@/lib/quiz-labels'

const noSubscribe = () => () => {}

function GoogleIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
      <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.27-4.74 3.27-8.1z" />
      <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84A11 11 0 0 0 12 23z" />
      <path fill="#FBBC05" d="M5.84 14.1a6.6 6.6 0 0 1 0-4.2V7.06H2.18a11 11 0 0 0 0 9.88l3.66-2.84z" />
      <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84C6.71 7.31 9.14 5.38 12 5.38z" />
    </svg>
  )
}

const choiceCls = (active: boolean) =>
  `flex w-full items-center justify-between gap-3 rounded-xl border px-4 py-3.5 text-start text-sm font-medium transition ${
    active ? 'border-brand bg-brand/5 text-foreground ring-2 ring-brand/20' : 'border-border bg-card text-foreground hover:border-brand/50 hover:bg-muted/40'}`

export default function DemarrerPage() {
  const { locale, setLocale } = useLang()
  const search = useSyncExternalStore(noSubscribe, () => window.location.search, () => null)
  const [state, setState] = useState<QuizState | null>(null)
  const [shown, setShown] = useState<number | null>(null)     // question on screen (back button), defaults to the API's
  const [carriers, setCarriers] = useState<QuizCarrier[]>([])
  const [instagramUrl, setInstagramUrl] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const lang: 'fr' | 'ar' = locale === 'ar' ? 'ar' : 'fr'
  const attribution = useMemo(() => (search === null ? {} : attributionFromUrl(search, sellioSignupMeta())), [search])
  const compte = search === null ? null : new URLSearchParams(search).get('compte')
  const noAccount = compte === 'aucun'
  const existingAccount = compte === 'existe'

  // The quiz exists in French and Arabic only.
  useEffect(() => { if (locale !== 'fr' && locale !== 'ar') setLocale('fr') }, [locale, setLocale])

  useEffect(() => {
    if (search === null) return
    sellioPageView()
    quizApi.options().then((o) => { setCarriers(o.carriers); setInstagramUrl(o.instagramUrl) }).catch(() => {})
    quizApi.start(attribution, lang).then(setState).catch(() => toast.error(tx('Réessayez dans un instant')))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search])

  async function run(fn: () => Promise<QuizState>) {
    setBusy(true)
    try {
      const s = await fn()
      setState(s); setShown(null)
      if (s.kind === 'passed') void sellioTrackQualified(s.qualifiedEventId, s.ordersPerDay, s.pains)
      window.scrollTo({ top: 0 })
    } catch (e) {
      const err = e as QuizApiError
      if (err.status === 409 && (err.message === 'session_expired' || err.message === 'incomplete')) {
        toast.error(tx('Votre session a expiré, on reprend.'))
        setState(await quizApi.start(attribution, lang).catch(() => null)); setShown(null)
      } else toast.error(tx(err.message))
    } finally { setBusy(false) }
  }

  const quiz = state?.kind === 'quiz' ? state : null
  const steps = visibleSteps(quiz?.answers.pains)
  const step = quiz ? (shown ?? quiz.step) : 0
  const index = steps.indexOf(step)
  const back = index > 0 ? () => setShown(steps[index - 1]!) : null

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <header className="flex items-center justify-between px-5 py-4">
        <Wordmark size={20} />
        <div className="flex rounded-lg border border-border p-0.5 text-xs font-medium">
          <button type="button" onClick={() => setLocale('fr')} className={`rounded-md px-2.5 py-1 ${lang === 'fr' ? 'bg-brand text-brand-foreground' : 'text-muted-foreground'}`}>FR</button>
          <button type="button" onClick={() => setLocale('ar')} className={`rounded-md px-2.5 py-1 ${lang === 'ar' ? 'bg-brand text-brand-foreground' : 'text-muted-foreground'}`}>العربية</button>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-md flex-1 flex-col px-5 pb-10">
        {quiz && (
          <div className="mb-6">
            <div className="mb-2 flex items-center justify-between text-xs text-muted-foreground">
              {back ? (
                <button type="button" onClick={back} className="inline-flex items-center gap-1 hover:text-foreground">
                  <ArrowLeft className="h-3.5 w-3.5 rtl:rotate-180" /> {tx('Retour')}
                </button>
              ) : <span />}
              <span>{tx('Étape {0} sur {1}', [index + 1, steps.length])}</span>
            </div>
            <div className="h-1.5 overflow-hidden rounded-full bg-muted">
              <div className="h-full rounded-full bg-brand transition-all" style={{ width: `${((index + 1) / steps.length) * 100}%` }} />
            </div>
          </div>
        )}

        {noAccount && quiz && step === 1 && (
          <p className="mb-4 rounded-lg border border-border bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
            {tx('Aucun compte Sellio avec ce compte Google. Répondez d’abord à ces quelques questions.')}
          </p>
        )}

        {!state ? (
          <div className="flex flex-1 items-center justify-center"><Loader2 className="h-6 w-6 animate-spin text-brand" /></div>
        ) : state.kind === 'locked' ? (
          <Locked until={state.until} instagramUrl={state.instagramUrl ?? instagramUrl} />
        ) : state.kind === 'no_carrier' ? (
          <NoCarrier busy={busy} onRestart={() => run(() => quizApi.restart(attribution, lang))} />
        ) : state.kind === 'passed' ? (
          <Passed existingAccount={existingAccount} phone={state.phone ?? null} />
        ) : step === 1 ? (
          <>
          {!noAccount && <Intro />}
          <Question title={tx('Combien de commandes recevez-vous par jour ?')} hint={tx('En moyenne, toutes plateformes confondues. Il n’y a pas de mauvaise réponse.')}>
            {ORDER_BUCKETS.map((b) => (
              <button key={b} type="button" disabled={busy} className={choiceCls(quiz!.answers.orders_bucket === b)}
                onClick={() => run(() => quizApi.answer({ step: 1, value: b }))}>
                {tx(BUCKET_LABEL[b]!)} <ArrowRight className="h-4 w-4 text-muted-foreground rtl:rotate-180" />
              </button>
            ))}
          </Question>
          </>
        ) : step === 2 ? (
          <Pains key="pains" initial={quiz!.answers.pains ?? []} initialOther={quiz!.answers.pain_other ?? ''} busy={busy}
            onSubmit={(values, other) => run(() => quizApi.answer({ step: 2, values, ...(values.includes('other') ? { other } : {}) }))} />
        ) : step === 3 ? (
          <Question title={tx('D’où viennent vos commandes ?')}>
            {ORDER_SOURCES.map((v) => (
              <button key={v} type="button" disabled={busy} className={choiceCls(quiz!.answers.order_source === v)}
                onClick={() => run(() => quizApi.answer({ step: 3, value: v }))}>
                {tx(SOURCE_LABEL[v]!)} <ArrowRight className="h-4 w-4 text-muted-foreground rtl:rotate-180" />
              </button>
            ))}
          </Question>
        ) : step === 4 ? (
          <Question title={tx('Avez-vous un site ?')}>
            {WEBSITES.map((v) => (
              <button key={v} type="button" disabled={busy} className={choiceCls(quiz!.answers.website === v)}
                onClick={() => run(() => quizApi.answer({ step: 4, value: v }))}>
                {tx(WEBSITE_LABEL[v]!)} <ArrowRight className="h-4 w-4 text-muted-foreground rtl:rotate-180" />
              </button>
            ))}
          </Question>
        ) : step === 5 ? (
          <CarrierStep key="carrier" carriers={carriers} initial={quiz!.answers.carrier_choice} initialOther={quiz!.answers.carrier_other_name ?? ''}
            busy={busy} onSubmit={(value, otherName) => run(() => quizApi.answer({ step: 5, value, ...(otherName ? { otherName } : {}) }))} />
        ) : (
          <Identity key="identity" busy={busy} initial={quiz!.answers} onSubmit={(b) => run(() => quizApi.submit(b))} />
        )}
      </main>
    </div>
  )
}

/** Above question 1 only: what Sellio does and what signing up costs, before asking anything (21-23 Dec: visitors
 *  from the ads left on a bare « how many orders a day? »). Every line is a fact of the product. */
function Intro() {
  const points = [
    tx('Vos clients confirment leur commande sur WhatsApp, en darija, en français ou en arabe'),
    tx('Les commandes confirmées partent chez votre société de livraison, sans les ressaisir'),
    tx('Inscription gratuite, en 1 minute environ. On vous appelle ensuite pour tout configurer avec vous.'),
  ]
  return (
    <section className="mb-6 rounded-2xl border border-brand/20 bg-brand/5 p-4">
      <p className="text-base font-bold leading-snug text-foreground">{tx('Moins d’appels, moins de retours : Sellio confirme vos commandes COD à votre place.')}</p>
      <ul className="mt-3 flex flex-col gap-2">
        {points.map((p) => (
          <li key={p} className="flex items-start gap-2 text-sm text-foreground/90">
            <Check className="mt-0.5 h-4 w-4 shrink-0 text-brand" /> <span>{p}</span>
          </li>
        ))}
      </ul>
      <p className="mt-3 text-xs text-muted-foreground">{tx('Quelques questions rapides pour voir si Sellio est fait pour votre boutique.')}</p>
    </section>
  )
}

function Question({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-3">
      <h1 className="text-xl font-bold text-foreground">{title}</h1>
      {hint && <p className="-mt-1 text-sm text-muted-foreground">{hint}</p>}
      <div className="mt-2 flex flex-col gap-2.5">{children}</div>
    </section>
  )
}

function Pains({ initial, initialOther, busy, onSubmit }: { initial: string[]; initialOther: string; busy: boolean; onSubmit: (v: string[], other: string) => void }) {
  const [sel, setSel] = useState<string[]>(initial)
  const [other, setOther] = useState(initialOther)
  const toggle = (p: string) => setSel((s) => (s.includes(p) ? s.filter((x) => x !== p) : [...s, p]))
  const otherOk = !sel.includes('other') || (other.trim().length >= 2 && other.trim().length <= 120)
  return (
    <Question title={tx('Qu’est-ce qui vous bloque aujourd’hui ?')} hint={tx('Choisissez tout ce qui vous concerne.')}>
      {PAINS.map((p) => (
        <button key={p} type="button" className={choiceCls(sel.includes(p))} onClick={() => toggle(p)} aria-pressed={sel.includes(p)}>
          {tx(PAIN_LABEL[p]!)}
          <span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border ${sel.includes(p) ? 'border-brand bg-brand text-brand-foreground' : 'border-border'}`}>
            {sel.includes(p) && <Check className="h-3.5 w-3.5" />}
          </span>
        </button>
      ))}
      {sel.includes('other') && (
        <input autoFocus maxLength={120} placeholder={tx('Précisez (2 à 120 caractères)')} value={other} onChange={(e) => setOther(e.target.value)} className={inputCls} />
      )}
      <button type="button" disabled={busy || sel.length === 0 || !otherOk} onClick={() => onSubmit(sel, other.trim())} className={`${primaryBtn} mt-2`}>
        {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : tx('Continuer')}
      </button>
    </Question>
  )
}

function CarrierStep({ carriers, initial, initialOther, busy, onSubmit }: {
  carriers: QuizCarrier[]; initial: string | null; initialOther: string; busy: boolean; onSubmit: (value: string, otherName?: string) => void
}) {
  const [other, setOther] = useState(initial === 'autre')
  const [name, setName] = useState(initialOther)
  return (
    <Question title={tx('Avec quelle société de livraison travaillez-vous ?')}>
      {carriers.map((c) => (
        <button key={c.slug} type="button" disabled={busy} className={choiceCls(initial === c.slug)} onClick={() => onSubmit(c.slug)}>
          {c.name} <ArrowRight className="h-4 w-4 text-muted-foreground rtl:rotate-180" />
        </button>
      ))}
      <button type="button" className={choiceCls(other)} onClick={() => setOther(true)}>{tx('Une autre société')}</button>
      {other && (
        <div className="flex gap-2">
          <input autoFocus maxLength={60} placeholder={tx('Nom de la société')} value={name} onChange={(e) => setName(e.target.value)} className={inputCls} />
          <button type="button" disabled={busy || name.trim().length < 2} onClick={() => onSubmit('autre', name.trim())} className={`${primaryBtn} shrink-0 px-4`}>
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : tx('Continuer')}
          </button>
        </div>
      )}
      <button type="button" disabled={busy} className={choiceCls(initial === 'none')} onClick={() => onSubmit('none')}>
        {tx('Je n’ai pas encore de société de livraison')}
      </button>
    </Question>
  )
}

function Identity({ initial, busy, onSubmit }: {
  initial: { shop_name: string | null; full_name: string | null; city: string | null; phone: string | null; shop_link: string | null }
  busy: boolean; onSubmit: (b: { shopName: string; fullName: string; city: string; phone: string; shopLink: string }) => void
}) {
  const [shopName, setShopName] = useState(initial.shop_name ?? '')
  const [fullName, setFullName] = useState(initial.full_name ?? '')
  const [city, setCity] = useState(initial.city ?? '')
  const [phone, setPhone] = useState(initial.phone ? `0${initial.phone.slice(4)}` : '')
  const [shopLink, setShopLink] = useState(initial.shop_link ?? '')
  function submit() {
    if (shopName.trim().length < 2 || shopName.trim().length > 60) return toast.error(tx('Nom de la boutique : 2 à 60 caractères'))
    if (fullName.trim().length < 2) return toast.error(tx('Entrez votre nom complet'))
    if (city.trim().length < 2) return toast.error(tx('Entrez votre ville'))
    if (!isMoroccanMobile(phone)) return toast.error(tx('Numéro WhatsApp invalide : 06 ou 07 suivi de 8 chiffres'))
    if (shopLink.trim().length < 3) return toast.error(tx('Lien Instagram ou site invalide'))
    onSubmit({ shopName: shopName.trim(), fullName: fullName.trim(), city: city.trim(), phone: phone.trim(), shopLink: shopLink.trim() })
  }
  return (
    <Question title={tx('Dernière étape : votre boutique')}>
      <input maxLength={60} autoComplete="organization" placeholder={tx('Nom de la boutique')} value={shopName} onChange={(e) => setShopName(e.target.value)} className={inputCls} />
      <input maxLength={80} autoComplete="name" placeholder={tx('Nom et prénom')} value={fullName} onChange={(e) => setFullName(e.target.value)} className={inputCls} />
      <input maxLength={60} autoComplete="address-level2" placeholder={tx('Ville')} value={city} onChange={(e) => setCity(e.target.value)} className={inputCls} />
      <input type="tel" dir="ltr" autoComplete="tel" placeholder={tx('WhatsApp (06 ou 07…)')} value={phone} onChange={(e) => setPhone(e.target.value)} className={`${inputCls} rtl:text-right`} />
      <input dir="ltr" maxLength={300} placeholder={tx('Instagram (@maboutique) ou lien de votre site')} value={shopLink} onChange={(e) => setShopLink(e.target.value)} className={`${inputCls} rtl:text-right`} />
      <button type="button" disabled={busy} onClick={submit} className={`${primaryBtn} mt-2`}>
        {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : tx('Continuer')}
      </button>
    </Question>
  )
}

function Locked({ until, instagramUrl }: { until: string; instagramUrl: string | null }) {
  const date = new Date(until).toLocaleDateString(intlLocale(), { day: 'numeric', month: 'long', year: 'numeric' })
  return (
    <section className="flex flex-1 flex-col justify-center gap-4 text-center">
      <h1 className="text-xl font-bold text-foreground">{tx('Merci pour votre intérêt !')}</h1>
      <p className="text-sm leading-relaxed text-muted-foreground">
        {tx('Sellio est fait pour les boutiques qui reçoivent déjà des commandes chaque jour. Lancez vos premières ventes, puis revenez nous voir : vous pourrez refaire le questionnaire à partir du {0}.', [date])}
      </p>
      {instagramUrl && (
        <a href={instagramUrl} target="_blank" rel="noopener noreferrer" className={`${primaryBtn} px-5`}>
          <ExternalLink className="h-4 w-4" /> {tx('Suivez nos conseils sur Instagram')}
        </a>
      )}
    </section>
  )
}

function NoCarrier({ busy, onRestart }: { busy: boolean; onRestart: () => void }) {
  return (
    <section className="flex flex-1 flex-col justify-center gap-4 text-center">
      <h1 className="text-xl font-bold text-foreground">{tx('Il vous faut une société de livraison')}</h1>
      <p className="text-sm leading-relaxed text-muted-foreground">
        {tx('Sellio envoie vos commandes confirmées directement à votre société de livraison. Ouvrez un compte chez l’une d’elles (Ozon, Sendit, Ameex, Coliix…), puis revenez : c’est rapide.')}
      </p>
      <button type="button" disabled={busy} onClick={onRestart} className={`${primaryBtn} px-5`}>
        {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <><RotateCcw className="h-4 w-4" /> {tx('Recommencer')}</>}
      </button>
    </section>
  )
}

/** The email of the sign-in already belongs to an older Sellio account: the answers are kept, Sellio calls him. */
function ExistingAccount({ phone }: { phone: string | null }) {
  const local = localPhone(phone)
  return (
    <div className="rounded-xl border border-brand/30 bg-brand/5 p-4 text-sm leading-relaxed text-foreground">
      <p className="flex items-center gap-2 font-semibold"><MessageCircle className="h-4 w-4 text-brand" /> {tx('Vous avez déjà un compte Sellio avec cet email')}</p>
      <p className="mt-1.5 text-muted-foreground">
        {local
          ? tx('Vos réponses sont bien reçues. L’équipe Sellio vous contacte sur WhatsApp au {0} pour ouvrir votre compte avec vous.', [local])
          : tx('Vos réponses sont bien reçues. L’équipe Sellio vous contacte sur WhatsApp pour ouvrir votre compte avec vous.')}
      </p>
    </div>
  )
}

function Passed({ existingAccount, phone }: { existingAccount: boolean; phone: string | null }) {
  const supabase = createClient()
  const [mode, setMode] = useState<'choice' | 'email' | 'code'>('choice')
  const [existing, setExisting] = useState(existingAccount)
  const [email, setEmail] = useState('')
  const [code, setCode] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [cooldown, setCooldown] = useState(0)

  useEffect(() => {
    if (cooldown <= 0) return
    const t = setInterval(() => setCooldown((c) => (c <= 1 ? 0 : c - 1)), 1000)
    return () => clearInterval(t)
  }, [cooldown])

  async function google() {
    const { error } = await supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: window.location.origin + '/auth/callback' } })
    if (error) toast.error(error.message)
  }

  async function sendCode() {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) { toast.error(tx('Email invalide')); return }
    setBusy(true)
    try {
      const r = await quizApi.sendEmailCode(email.trim())
      if (r.devCode) console.info('[dev] code', r.devCode)
      setMode('code'); setCooldown(60)
      toast.success(tx('Code envoyé par email'))
    } catch (e) {
      const err = e as QuizApiError
      if (err.message === 'email_already_registered') { setExisting(true); setMode('choice') }
      else if (err.message === 'rate_limited') { toast.error(tx('Trop de demandes, réessayez dans {0} min', [Math.ceil((err.data?.retryAfterSeconds ?? 600) / 60)])) }
      else if (err.message === 'quiz_required') window.location.reload()
      else toast.error(tx('Impossible d’envoyer le code pour le moment. Utilisez Google ou réessayez plus tard.'))
    } finally { setBusy(false) }
  }

  async function create() {
    if (!/^\d{6}$/.test(code)) { toast.error(tx('Entrez le code à 6 chiffres')); return }
    if (password.length < 8) { toast.error(tx('Mot de passe : 8 caractères minimum')); return }
    setBusy(true)
    try {
      const r = await quizApi.emailSignup(email.trim(), code, password)
      const { error } = await supabase.auth.signInWithPassword({ email: email.trim().toLowerCase(), password })
      if (error) { toast.error(tx('Compte créé : connectez-vous.')); window.location.href = '/login'; return }
      await sellioTrackSignup(r.metaEventId)
      window.location.href = '/dashboard'
    } catch (e) {
      const err = e as QuizApiError
      if (err.message === 'invalid') toast.error(tx('Code incorrect ({0} essais restants)', [err.data?.remainingAttempts ?? 0]))
      else if (err.message === 'expired' || err.message === 'locked') { toast.error(tx('Code expiré, redemandez-en un')); setCode('') }
      else if (err.message === 'email_already_registered') { setExisting(true); setMode('choice'); setCode('') }
      else if (err.message === 'quiz_required') window.location.reload()
      else toast.error(tx('Création échouée, réessayez'))
    } finally { setBusy(false) }
  }

  return (
    <section className="flex flex-1 flex-col justify-center gap-4">
      <div className="text-center">
        <h1 className="text-xl font-bold text-foreground">{tx('Sellio est fait pour vous !')}</h1>
        {!existing && <p className="mt-1 text-sm text-muted-foreground">{tx('Créez votre compte gratuit pour continuer.')}</p>}
      </div>
      {existing ? (
        <ExistingAccount phone={phone} />
      ) : mode === 'choice' ? (
        <>
          <button type="button" onClick={google}
            className="flex w-full items-center justify-center gap-3 rounded-xl border border-border bg-card py-4 text-base font-semibold text-foreground shadow-sm transition hover:bg-muted/50">
            <GoogleIcon /> {tx('Continuer avec Google')}
          </button>
          <button type="button" onClick={() => setMode('email')} className="inline-flex items-center justify-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
            <Mail className="h-4 w-4" /> {tx('ou créer un compte avec mon email')}
          </button>
        </>
      ) : mode === 'email' ? (
        <div className="flex flex-col gap-3">
          <input type="email" dir="ltr" autoComplete="email" placeholder={tx('Votre email')} value={email} onChange={(e) => setEmail(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && sendCode()} className={`${inputCls} rtl:text-right`} />
          <button type="button" disabled={busy} onClick={sendCode} className={primaryBtn}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : tx('Recevoir le code')}</button>
          <button type="button" onClick={() => setMode('choice')} className="text-xs text-muted-foreground hover:text-foreground">{tx('Retour')}</button>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          <p className="text-sm text-muted-foreground">{tx('Code envoyé par email à {0}', [email.trim()])}</p>
          <input inputMode="numeric" maxLength={6} placeholder={tx('Code à 6 chiffres')} value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))} className={`${inputCls} text-center text-lg tracking-[0.3em]`} />
          <PasswordField value={password} onChange={setPassword} placeholder={tx('Mot de passe (8 caractères min.)')} autoComplete="new-password" onEnter={create} />
          <button type="button" disabled={busy} onClick={create} className={primaryBtn}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : tx('Créer mon compte')}</button>
          <div className="flex justify-between text-xs">
            <button type="button" onClick={() => { setMode('email'); setCode('') }} className="text-muted-foreground hover:text-foreground">{tx('Changer d’email')}</button>
            <button type="button" disabled={cooldown > 0 || busy} onClick={sendCode} className="text-brand disabled:text-muted-foreground">
              {cooldown > 0 ? tx('Renvoyer dans {0}s', [cooldown]) : tx('Renvoyer le code')}
            </button>
          </div>
        </div>
      )}
      <p className="text-center text-xs text-muted-foreground">
        {tx('Déjà un compte ?')}{' '}<a href="/login" className="font-medium text-brand hover:underline">{tx('Se connecter')}</a>
      </p>
    </section>
  )
}
