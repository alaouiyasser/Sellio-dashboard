'use client'
// Signup = qualification quiz (FR / AR). One question per screen; the API validates every answer and keeps the
// session in an httpOnly cookie. « 0 commande » goes on (founder's call list, called last), « pas de société de
// livraison » → stop without lock; an old lock still shows its date until it expires. Passed → account on the same page:
// WhatsApp number + email + password (no code; login = number), or Google. Then /en-attente until the founder activates it.
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { toast } from 'sonner'
import {
  ArrowLeft, ArrowRight, Boxes, Camera, Check, ChevronDown, CircleHelp, Ellipsis, ExternalLink, Gift, Globe, Keyboard, Layers, Loader2,
  MessageCircle, MessagesSquare, Package, PenLine, Rocket, RotateCcw, ShoppingBag, ShoppingCart, Shuffle, Sprout, Store, TrendingUp, Truck,
  type LucideIcon,
} from 'lucide-react'
import { createClient } from '@/lib/supabase'
import { inputCls, primaryBtn } from '@/lib/auth-client'
import { PasswordField } from '@/components/auth/PasswordField'
import { useLang } from '@/components/layout/LanguageProvider'
import Wordmark from '@/components/layout/Wordmark'
import BrandLogo from '@/components/common/BrandLogo'
import { tx, intlLocale } from '@/lib/i18n'
import { sellioPageView, sellioSignupMeta, sellioTrackQualified, sellioTrackSerious, sellioTrackSignup } from '@/lib/sellio-pixel'
import {
  ORDER_BUCKETS, ORDER_SOURCES, PAINS, WEBSITES, QuizApiError, attributionFromUrl, isMoroccanMobile, quizApi, visibleSteps,
  type QuizCarrier, type QuizState,
} from '@/lib/quiz-api'
import { BUCKET_LABEL, PAIN_LABEL, SOURCE_LABEL, WEBSITE_LABEL } from '@/lib/quiz-labels'
import { signupSummary, type SignupSummary, type SummaryAnswers } from '@/lib/signup-summary'
import { SIGNUP_PROFILE_KEY, WELCOME_START_HASH, Welcome } from '@/components/quiz/SignupScreens'
import { isInAppBrowser, SIGNUP_DRAFT_KEY, trackForm, watchLeave, type FormError, type FormField } from '@/lib/signup-form-events'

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
  `su-item flex w-full items-center justify-between gap-3 rounded-xl border px-3 py-3 text-start text-[15px] font-medium transition duration-200 ${
    active ? 'border-brand bg-brand/5 text-foreground ring-2 ring-brand/20' : 'border-border bg-card text-foreground hover:-translate-y-px hover:border-brand/50 hover:bg-muted/40 hover:shadow-sm'}`
/** Icons of the generic answers. Named companies show their own logo (public/carriers, public/platforms via BrandLogo);
 *  Instagram and WhatsApp: the founder's files in public/brand. */
const BUCKET_ICON: Record<string, LucideIcon> = { '0': Sprout, '1-5': Package, '6-15': Boxes, '16-30': TrendingUp, '30+': Rocket }
const PAIN_ICON: Record<string, LucideIcon> = { no_site: Store, messages_overload: MessagesSquare, carrier_entry: Keyboard, disorganized: Shuffle, other: Ellipsis }
const SOURCE_ICON: Record<string, LucideIcon> = { instagram_dm: Camera, whatsapp: MessageCircle, site: Globe, plusieurs: Layers }
const WEBSITE_ICON: Record<string, LucideIcon> = { non: Store, shopify: ShoppingBag, youcan: ShoppingCart, woocommerce: Store, autre: Globe }
/** Answers that show a company's own logo instead of an icon. */
const WEBSITE_BRANDS = new Set(['shopify', 'youcan', 'woocommerce'])
/** « Pas de site » answers: Sellio's own S and a line saying the site can be made with Sellio (the saved value is unchanged). */
const SELLIO_SITE_SUB = 'Créez votre boutique en ligne avec Sellio'
/** The start of a choice: its logo or icon in a tile (brand-filled or ringed once chosen), its label and an optional second line. */
function ChoiceLabel({ icon: Icon, brand, sellio, sub, active, children }: {
  icon: LucideIcon; brand?: string; sellio?: boolean; sub?: string; active: boolean; children: React.ReactNode
}) {
  const ring = `rounded-lg transition-shadow duration-200 ${active ? 'ring-2 ring-brand ring-offset-2 ring-offset-card' : ''}`
  return (
    <span className="flex min-w-0 items-center gap-3">
      {sellio ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src="/brand/sellio-s.svg" alt="" width={36} height={36} className={`h-9 w-9 shrink-0 ${ring}`} />
      ) : brand ? (
        <span className={`shrink-0 ${ring}`}><BrandLogo id={brand} kind="other" size={36} /></span>
      ) : (
        <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-lg transition-colors duration-200 ${active ? 'bg-brand text-brand-foreground' : 'bg-brand/10 text-brand'}`}>
          <Icon className="h-[18px] w-[18px]" />
        </span>
      )}
      <span className="flex min-w-0 flex-col">
        <span>{children}</span>
        {sub && <span className="mt-0.5 text-xs font-normal text-muted-foreground">{sub}</span>}
      </span>
    </span>
  )
}
/** Stagger index of a choice (.su-item in globals.css). */
const stagger = (i: number) => ({ '--i': i } as React.CSSProperties)
/** The end of a one-tap choice: a spinner while it is saved, the check when it is the answer, else an arrow. */
function ChoiceEnd({ active, saving }: { active: boolean; saving: boolean }) {
  if (saving) return <Loader2 className="h-4 w-4 shrink-0 animate-spin text-brand" />
  if (active) return <span className="su-pop grid h-5 w-5 shrink-0 place-items-center rounded-full bg-brand text-brand-foreground"><Check className="h-3.5 w-3.5" /></span>
  return <ArrowRight className="h-4 w-4 shrink-0 text-muted-foreground rtl:rotate-180" />
}
const WELCOMED_KEY = 'sellio_quiz_welcomed'

export default function DemarrerPage() {
  const { locale, setLocale } = useLang()
  const search = useSyncExternalStore(noSubscribe, () => window.location.search, () => null)
  const [state, setState] = useState<QuizState | null>(null)
  const [shown, setShown] = useState<number | null>(null)     // question on screen (back button), defaults to the API's
  const [carriers, setCarriers] = useState<QuizCarrier[]>([])
  const [instagramUrl, setInstagramUrl] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  /** The one-tap answer being saved: its button shows a spinner, then its check. */
  const [picked, setPicked] = useState<string | null>(null)
  /** The welcome screen is shown once per tab, before question 1. */
  // Read like `search` (false while pre-rendering and hydrating), so the pre-rendered welcome screen and the browser's
  // first render match.
  // « Commencer » tapped before the script was ready leaves #commencer in the address: it counts as pressed.
  const welcomedBefore = useSyncExternalStore(noSubscribe, () => {
    if (window.location.hash === `#${WELCOME_START_HASH}`) return true
    try { return sessionStorage.getItem(WELCOMED_KEY) === '1' } catch { return false }
  }, () => false)
  const [startedNow, setStartedNow] = useState(false)
  const welcomed = welcomedBefore || startedNow
  /** The answers so far, kept for « Votre profil Sellio » on the account page (the submit answer carries none). */
  const [answers, setAnswers] = useState<SummaryAnswers | null>(null)
  const lang: 'fr' | 'ar' = locale === 'ar' ? 'ar' : 'fr'
  const attribution = useMemo(() => (search === null ? {} : attributionFromUrl(search, sellioSignupMeta())), [search])
  const noAccount = search !== null && new URLSearchParams(search).get('compte') === 'aucun'

  // The quiz exists in French and Arabic only.
  useEffect(() => { if (locale !== 'fr' && locale !== 'ar') setLocale('fr') }, [locale, setLocale])

  useEffect(() => {
    if (search === null) return
    sellioPageView()
    quizApi.options().then((o) => { setCarriers(o.carriers); setInstagramUrl(o.instagramUrl) }).catch(() => {})
    quizApi.start(attribution, lang).then((s) => {
      if (s.kind === 'quiz') setAnswers(s.answers)
      if (s.kind === 'passed' && s.answers) setAnswers(s.answers)
      setState(s)
    }).catch(() => toast.error(tx('Réessayez dans un instant')))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search])

  async function run(fn: () => Promise<QuizState>) {
    setBusy(true)
    try {
      const s = await fn()
      if (s.kind === 'quiz') setAnswers(s.answers)
      if (s.kind === 'passed' && s.answers) setAnswers(s.answers)
      setState(s); setShown(null)
      if (s.kind === 'quiz' && s.seriousEventId) sellioTrackSerious(s.seriousEventId, s.answers.orders_bucket)
      if (s.kind === 'passed') void sellioTrackQualified(s.qualifiedEventId, s.ordersPerDay, s.pains)
      window.scrollTo({ top: 0 })
    } catch (e) {
      const err = e as QuizApiError
      if (err.status === 409 && (err.message === 'session_expired' || err.message === 'incomplete')) {
        toast.error(tx('Votre session a expiré, on reprend.'))
        setState(await quizApi.start(attribution, lang).catch(() => null)); setShown(null)
      } else toast.error(tx(err.message))
    } finally { setBusy(false); setPicked(null) }
  }
  /** Step 6: saves the shop details (the lead the founder calls, Sellio's QualifiedLead event once), then the page creates
   *  the account. The page stays on screen when it passes, so nothing typed is lost; null when it was not saved. */
  async function saveIdentity(b: { shopName: string; fullName: string; city: string; phone: string; shopLink: string }): Promise<QuizState | null> {
    try {
      const s = await quizApi.submit(b)
      if (s.kind === 'passed') {
        setAnswers((a) => ({ ...(a ?? {}), shop_name: b.shopName }))
        void sellioTrackQualified(s.qualifiedEventId, s.ordersPerDay, s.pains)
        setState({ ...s, answers: quiz ? { ...quiz.answers, shop_name: b.shopName, full_name: b.fullName, city: b.city, phone: s.phone, shop_link: b.shopLink } : null })
      } else { setState(s); setShown(null); window.scrollTo({ top: 0 }) }
      return s
    } catch (e) {
      const err = e as QuizApiError
      if (err.status === 409 && (err.message === 'session_expired' || err.message === 'incomplete')) {
        toast.error(tx('Votre session a expiré, on reprend.'))
        setState(await quizApi.start(attribution, lang).catch(() => null)); setShown(null)
      } else toast.error(tx(err.message))
      return null
    }
  }
  /** A one-tap answer: its button reacts at once (spinner, then check), then the next screen slides in. */
  const pick = (step: number, value: string) => { setPicked(`${step}:${value}`); void run(() => quizApi.answer({ step, value })) }
  const saving = (step: number, value: string) => busy && picked === `${step}:${value}`
  function start() { try { sessionStorage.setItem(WELCOMED_KEY, '1') } catch {} ; setStartedNow(true); window.scrollTo({ top: 0 }) }

  const quiz = state?.kind === 'quiz' ? state : null
  const steps = visibleSteps(quiz?.answers.pains)
  const step = quiz ? (shown ?? quiz.step) : 0
  const index = steps.indexOf(step)
  const back = index > 0 ? () => setShown(steps[index - 1]!) : null
  // The welcome screen needs nothing from the API: it shows at once, in the pre-rendered page, while the session loads
  // (a phone on a slow connection saw only a spinner for 4 to 9 s). A returning visitor's answers replace it on arrival.
  const showWelcome = !welcomed && !noAccount && (!state || (!!quiz && step === 1 && !quiz.answers.orders_bucket))
  /** Step 6 = the shop details and the account on one page; a passed visitor (identity already saved) lands there too. */
  const accountScreen = state?.kind === 'passed' || (!!quiz && !showWelcome && step === 6)
  const passedSteps = visibleSteps(state?.kind === 'passed' ? (state.answers?.pains ?? answers?.pains) : null)
  const progress = quiz && !showWelcome ? { index, total: steps.length } : state?.kind === 'passed' ? { index: passedSteps.length - 1, total: passedSteps.length } : null
  /** One key per screen: a new key replays the slide-in (.su-step). */
  const screen = showWelcome ? 'welcome' : !state ? 'loading' : accountScreen ? 'account' : state.kind === 'quiz' ? (showWelcome ? 'welcome' : `q${step}`) : state.kind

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
        {progress && (
          <div className="mb-6">
            <div className="mb-2 flex items-center justify-between text-xs text-muted-foreground">
              {back ? (
                <button type="button" onClick={back} className="inline-flex items-center gap-1 hover:text-foreground">
                  <ArrowLeft className="h-3.5 w-3.5 rtl:rotate-180" /> {tx('Retour')}
                </button>
              ) : <span />}
              <span>{tx('Étape {0} sur {1}', [progress.index + 1, progress.total])}</span>
            </div>
            <div className="h-1.5 overflow-hidden rounded-full bg-muted">
              <div className="su-bar h-full rounded-full bg-brand transition-all duration-500 ease-out" style={{ width: `${((progress.index + 1) / progress.total) * 100}%` }} />
            </div>
          </div>
        )}

        {noAccount && quiz && step === 1 && (
          <p className="mb-4 rounded-lg border border-border bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
            {tx('Aucun compte Sellio avec ce compte Google. Répondez d’abord à ces quelques questions.')}
          </p>
        )}

        <div key={screen} className="su-step flex flex-1 flex-col">
        {showWelcome ? (
          <Welcome onStart={start} />
        ) : !state ? (
          <div className="flex flex-1 items-center justify-center"><Loader2 className="h-6 w-6 animate-spin text-brand" /></div>
        ) : state.kind === 'locked' ? (
          <Locked until={state.until} instagramUrl={state.instagramUrl ?? instagramUrl} />
        ) : state.kind === 'no_carrier' ? (
          <NoCarrier busy={busy} onRestart={() => run(() => quizApi.restart(attribution, lang))} />
        ) : accountScreen ? (
          <AccountStep key="account" passed={state.kind === 'passed'} redoing={busy}
            initial={state.kind === 'passed' ? (state.answers ?? null) : quiz!.answers}
            summary={signupSummary(answers, carriers)} onIdentity={saveIdentity}
            onRedo={() => run(() => quizApi.restart(attribution, lang))} />
        ) : step === 1 ? (
          <>
          <Question title={tx('Combien de commandes recevez-vous par jour ?')} hint={tx('En moyenne, toutes plateformes confondues. Il n’y a pas de mauvaise réponse.')}>
            {ORDER_BUCKETS.map((b, i) => (
              <button key={b} type="button" disabled={busy} className={choiceCls(quiz!.answers.orders_bucket === b || saving(1, b))} style={stagger(i)}
                onClick={() => pick(1, b)}>
                <ChoiceLabel icon={BUCKET_ICON[b]!} active={quiz!.answers.orders_bucket === b || saving(1, b)}>{tx(BUCKET_LABEL[b]!)}</ChoiceLabel> <ChoiceEnd active={quiz!.answers.orders_bucket === b} saving={saving(1, b)} />
              </button>
            ))}
          </Question>
          </>
        ) : step === 2 ? (
          <Pains key="pains" initial={quiz!.answers.pains ?? []} initialOther={quiz!.answers.pain_other ?? ''} busy={busy}
            onSubmit={(values, other) => run(() => quizApi.answer({ step: 2, values, ...(values.includes('other') ? { other } : {}) }))} />
        ) : step === 3 ? (
          <Question title={tx('D’où viennent vos commandes ?')}>
            {ORDER_SOURCES.map((v, i) => (
              <button key={v} type="button" disabled={busy} className={choiceCls(quiz!.answers.order_source === v || saving(3, v))} style={stagger(i)}
                onClick={() => pick(3, v)}>
                <ChoiceLabel icon={SOURCE_ICON[v]!} brand={v === 'instagram_dm' || v === 'whatsapp' ? v : undefined} active={quiz!.answers.order_source === v || saving(3, v)}>{tx(SOURCE_LABEL[v]!)}</ChoiceLabel> <ChoiceEnd active={quiz!.answers.order_source === v} saving={saving(3, v)} />
              </button>
            ))}
          </Question>
        ) : step === 4 ? (
          <Question title={tx('Avez-vous un site ?')}>
            {WEBSITES.map((v, i) => (
              <button key={v} type="button" disabled={busy} className={choiceCls(quiz!.answers.website === v || saving(4, v))} style={stagger(i)}
                onClick={() => pick(4, v)}>
                <ChoiceLabel icon={WEBSITE_ICON[v]!} brand={WEBSITE_BRANDS.has(v) ? v : undefined} sellio={v === 'non'} sub={v === 'non' ? tx(SELLIO_SITE_SUB) : undefined}
                  active={quiz!.answers.website === v || saving(4, v)}>{tx(WEBSITE_LABEL[v]!)}</ChoiceLabel> <ChoiceEnd active={quiz!.answers.website === v} saving={saving(4, v)} />
              </button>
            ))}
          </Question>
        ) : step === 5 ? (
          <CarrierStep key="carrier" carriers={carriers} initial={quiz!.answers.carrier_choice} initialOther={quiz!.answers.carrier_other_name ?? ''}
            busy={busy} onSubmit={(value, otherName) => run(() => quizApi.answer({ step: 5, value, ...(otherName ? { otherName } : {}) }))} />
        ) : null}
        </div>

        {/* Bottom of each question: what is left (the screen no longer ends on empty space). */}
        {progress && progress.index >= 0 && (
          <p className="su-item mt-auto flex items-center justify-center gap-1.5 pt-8 text-xs text-muted-foreground" style={stagger(6)}>
            <Gift className="h-3.5 w-3.5 text-brand" /> {tx('Inscription gratuite')}
            {progress.total - progress.index - 1 > 0 && <><span aria-hidden>·</span> {stepsLeftLabel(progress.total - progress.index - 1)}</>}
          </p>
        )}
      </main>
    </div>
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
      {PAINS.map((p, i) => (
        <button key={p} type="button" className={choiceCls(sel.includes(p))} style={stagger(i)} onClick={() => toggle(p)} aria-pressed={sel.includes(p)}>
          <ChoiceLabel icon={PAIN_ICON[p]!} sellio={p === 'no_site'} sub={p === 'no_site' ? tx(SELLIO_SITE_SUB) : undefined} active={sel.includes(p)}>{tx(PAIN_LABEL[p]!)}</ChoiceLabel>
          <span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border ${sel.includes(p) ? 'border-brand bg-brand text-brand-foreground' : 'border-border'}`}>
            {sel.includes(p) && <Check className="su-pop h-3.5 w-3.5" />}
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
  const [sent, setSent] = useState<string | null>(null)
  return (
    <Question title={tx('Avec quelle société de livraison travaillez-vous ?')}>
      {carriers.map((c, i) => (
        <button key={c.slug} type="button" disabled={busy} className={choiceCls(initial === c.slug || (busy && sent === c.slug))} style={stagger(i)}
          onClick={() => { setSent(c.slug); onSubmit(c.slug) }}>
          <ChoiceLabel icon={Truck} brand={c.slug} active={initial === c.slug || (busy && sent === c.slug)}>{c.name}</ChoiceLabel> <ChoiceEnd active={initial === c.slug} saving={busy && sent === c.slug} />
        </button>
      ))}
      {/* Opens the name field below (no answer is sent yet): a chevron, not the arrow of the one-tap answers. */}
      <button type="button" className={choiceCls(other)} style={stagger(carriers.length)} onClick={() => setOther((o) => !o)} aria-expanded={other}>
        <ChoiceLabel icon={PenLine} active={other}>{tx('Une autre société')}</ChoiceLabel>
        <ChevronDown className={`h-4 w-4 shrink-0 text-muted-foreground transition-transform duration-200 ${other ? 'rotate-180' : ''}`} />
      </button>
      {other && (
        <div className="flex gap-2">
          <input autoFocus maxLength={60} placeholder={tx('Nom de la société')} value={name} onChange={(e) => setName(e.target.value)} className={inputCls} />
          <button type="button" disabled={busy || name.trim().length < 2} onClick={() => onSubmit('autre', name.trim())} className={`${primaryBtn} shrink-0 px-4`}>
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : tx('Continuer')}
          </button>
        </div>
      )}
      <button type="button" disabled={busy} className={choiceCls(initial === 'none' || (busy && sent === 'none'))} style={stagger(carriers.length + 1)}
        onClick={() => { setSent('none'); onSubmit('none') }}>
        <ChoiceLabel icon={CircleHelp} active={initial === 'none' || (busy && sent === 'none')}>{tx('Je n’ai pas encore de société de livraison')}</ChoiceLabel>
        <ChoiceEnd active={initial === 'none'} saving={busy && sent === 'none'} />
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

/** « +212612345678 » (API) → « 0612345678 » (how the merchant types it). */
const localPhone = (p: string | null | undefined) => (p && p.startsWith('+212') ? `0${p.slice(4)}` : p ?? '')

/** « Plus que 3 étapes » under each question (Arabic plural forms: one, two, then a number). */
function stepsLeftLabel(n: number) {
  return n === 1 ? tx('Plus qu’une étape') : n === 2 ? tx('Plus que deux étapes') : tx('Plus que {0} étapes', [n])
}

type Identity = { shopName: string; fullName: string; city: string; phone: string; shopLink: string }
type FieldKey = keyof Identity | 'email' | 'password'

/**
 * What was typed on the account page, kept on this phone only (never the password) so that nothing is lost when the
 * merchant leaves the in-app browser to look something up and the page reloads (27 Dec 2026). Removed once the
 * account exists (here, or on /en-attente after Google).
 */
const DRAFT_FIELDS = ['shopName', 'fullName', 'city', 'shopLink', 'phone', 'email'] as const
function readDraft(): Partial<Record<FieldKey, string>> {
  try {
    const d = JSON.parse(localStorage.getItem(SIGNUP_DRAFT_KEY) ?? '{}') as Record<string, unknown>
    const out: Partial<Record<FieldKey, string>> = {}
    for (const k of DRAFT_FIELDS) if (typeof d[k] === 'string') out[k] = (d[k] as string).slice(0, 300)
    return out
  } catch { return {} }
}
function saveDraft(v: Record<FieldKey, string>) {
  try {
    const d: Record<string, string> = {}
    for (const k of DRAFT_FIELDS) if (v[k].trim()) d[k] = v[k]
    if (Object.keys(d).length) localStorage.setItem(SIGNUP_DRAFT_KEY, JSON.stringify(d))
  } catch { /* private mode: nothing kept */ }
}
const clearDraft = () => { try { localStorage.removeItem(SIGNUP_DRAFT_KEY) } catch {} }

/** A labelled field with its own error line (the label stays visible while the merchant types). */
function AField({ id, label, error, i, children }: { id: string; label: string; error?: string; i: number; children: React.ReactNode }) {
  return (
    <div className="su-item flex flex-col gap-1.5" style={stagger(i)} onFocusCapture={() => trackForm('focus', id.slice(3) as FormField)}>
      <label htmlFor={id} className="text-sm font-medium text-foreground">{label}</label>
      {children}
      {error && <p className="su-pop text-xs font-medium text-destructive" role="alert">{error}</p>}
    </div>
  )
}

/**
 * Step 6 (founder's rule, 25 Dec 2026): the shop details and the account on ONE page. The WhatsApp number is typed
 * once: it is the number the founder calls and the login. « Créer mon compte » saves the shop details first (the lead
 * stays in the founder's call list even if the account step fails), then creates the account and opens /en-attente
 * (« Votre compte est créé », when to be called). Google saves the shop details, then signs in with Google. Once saved,
 * the shop details are shown read-only (the founder calls with them); the number, email and password stay editable,
 * and every error shows under its own field with what was typed kept.
 */
function AccountStep({ initial, passed, redoing, summary, onIdentity, onRedo }: {
  initial: { shop_name: string | null; full_name: string | null; city: string | null; phone: string | null; shop_link: string | null } | null
  passed: boolean; redoing: boolean; summary: SignupSummary | null
  onIdentity: (b: Identity) => Promise<QuizState | null>; onRedo: () => void
}) {
  const supabase = createClient()
  const [v, setV] = useState<Record<FieldKey, string>>(() => {
    const d = readDraft()
    // Saved shop details (on the server) come first; what was typed on this phone fills the rest.
    return {
      shopName: initial?.shop_name || d.shopName || '', fullName: initial?.full_name || d.fullName || '', city: initial?.city || d.city || '',
      phone: localPhone(initial?.phone) || d.phone || '', shopLink: (initial?.shop_link ?? '').replace(/^https:\/\/instagram\.com\//, '') || d.shopLink || '',
      email: d.email ?? '', password: '',
    }
  })
  useEffect(() => { saveDraft(v) }, [v])
  useEffect(() => { trackForm('seen'); return watchLeave() }, [])
  // Google refuses to sign in inside Instagram's and Facebook's browser: the button is not offered there.
  const [inApp] = useState(() => typeof navigator !== 'undefined' && isInAppBrowser(navigator.userAgent))
  const [err, setErr] = useState<Partial<Record<FieldKey, string>>>({})
  const [busy, setBusy] = useState<null | 'create' | 'google'>(null)
  const sending = useRef(false)   // one account per click, even on a double tap
  const set = (k: FieldKey) => (value: string) => { setV((o) => ({ ...o, [k]: value })); setErr((e) => ({ ...e, [k]: undefined })) }
  const cls = (k: FieldKey) => `${inputCls} ${err[k] ? 'border-destructive ring-2 ring-destructive/15' : ''}`
  const lockedCls = passed ? ' bg-muted/40 text-muted-foreground' : ''

  /** Shop fields (only while not saved yet) and the number: the same rules as the API (parseIdentity). */
  function identityErrors(): Partial<Record<FieldKey, string>> {
    const e: Partial<Record<FieldKey, string>> = {}
    if (!passed) {
      const n = v.shopName.trim().length
      if (n < 2 || n > 60) e.shopName = tx('Nom de la boutique : 2 à 60 caractères')
      if (v.fullName.trim().length < 2) e.fullName = tx('Entrez votre nom complet')
      if (v.city.trim().length < 2) e.city = tx('Entrez votre ville')
      // The Instagram never blocks (founder's rule, 26 Dec 2026): the API keeps the username out of whatever is typed.
    }
    if (!isMoroccanMobile(v.phone)) e.phone = tx('Numéro WhatsApp invalide : 06 ou 07 suivi de 8 chiffres')
    return e
  }
  function accountErrors(): Partial<Record<FieldKey, string>> {
    const e: Partial<Record<FieldKey, string>> = {}
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.email.trim())) e.email = tx('Email invalide')
    if (v.password.length < 8) e.password = tx('Mot de passe : 8 caractères minimum')
    return e
  }
  const ORDER: FieldKey[] = ['shopName', 'fullName', 'city', 'phone', 'shopLink', 'email', 'password']
  /** The code saved for an error (never the value): the server's when given, else what the field's own rule says. */
  function codeOf(k: FieldKey): FormError {
    if (k === 'shopName') return v.shopName.trim().length > 60 ? 'too_long' : 'too_short'
    if (k === 'fullName' || k === 'city' || k === 'password') return 'too_short'
    return 'invalid'
  }
  function show(e: Partial<Record<FieldKey, string>>, codes: Partial<Record<FieldKey, FormError>> = {}) {
    for (const k of ORDER) if (e[k]) trackForm('error', k as FormField, codes[k] ?? codeOf(k))
    setErr(e)
    const first = ORDER.find((k) => e[k])
    if (first) document.getElementById(`su-${first}`)?.focus()
  }
  /** Saves the shop details once (passed session); true when they are saved. */
  async function saveShop(): Promise<boolean> {
    if (passed) return true
    const s = await onIdentity({ shopName: v.shopName.trim(), fullName: v.fullName.trim(), city: v.city.trim(), phone: v.phone.trim(), shopLink: v.shopLink.trim() })
    if (s?.kind !== 'passed') trackForm('error', null, 'refused')
    return s?.kind === 'passed'
  }
  /** « Votre profil Sellio » for the next page (/en-attente), this tab only. */
  function keepProfile() { try { if (summary) sessionStorage.setItem(SIGNUP_PROFILE_KEY, JSON.stringify({ ...summary, shop: v.shopName.trim() || summary.shop })) } catch {} }

  async function create() {
    if (sending.current) return
    trackForm('submit')
    const idErr = identityErrors()
    const accErr = accountErrors()
    if (Object.keys(idErr).length) { show({ ...idErr, ...accErr }); return }
    sending.current = true
    setBusy('create')
    let leaving = false
    try {
      // The lead first: kept for the founder's call even if the email or the password still has to be fixed.
      if (!(await saveShop())) return
      if (Object.keys(accErr).length) { show(accErr); return }
      const r = await quizApi.quizSignup({ phone: v.phone.trim(), email: v.email.trim(), password: v.password })
      const { error } = await supabase.auth.signInWithPassword({ email: r.loginEmail, password: v.password })
      clearDraft()
      if (error) { toast.error(tx('Compte créé : connectez-vous avec votre numéro WhatsApp et votre mot de passe.')); leaving = true; window.location.href = '/login'; return }
      keepProfile()
      await sellioTrackSignup(r.metaEventId)
      leaving = true
      window.location.href = '/en-attente'
    } catch (e) {
      const err = e as QuizApiError
      if (err.message === 'phone_already_registered') show({ phone: tx('Ce numéro a déjà un compte Sellio : connectez-vous avec votre numéro et votre mot de passe.') }, { phone: 'taken' })
      // An older account opened with this email (before the WhatsApp login): say how to get in, or to use another email.
      else if (err.message === 'email_already_registered') show({ email: tx('Cet email a déjà un compte Sellio : connectez-vous avec cet email et votre mot de passe, ou entrez un autre email.') }, { email: 'taken' })
      else if (err.message === 'invalid_phone') show({ phone: tx('Numéro WhatsApp invalide : 06 ou 07 suivi de 8 chiffres') })
      else if (err.message === 'invalid_email') show({ email: tx('Email invalide') })
      else if (err.message === 'weak_password') show({ password: tx('Mot de passe : 8 caractères minimum') })
      // Never a silent reload (the page looked frozen, 25 Dec 2026): say what happened, then start the questions again.
      else if (err.message === 'quiz_required') { trackForm('error', null, 'expired'); toast.error(tx('Votre questionnaire a expiré : répondez-y à nouveau, cela prend 2 minutes.'), { duration: 8000 }); onRedo() }
      else if (err.message === 'locked') { trackForm('error', null, 'locked'); toast.error(tx('Inscription impossible depuis cet appareil pour le moment.')); leaving = true; window.location.reload() }
      else if (err.status === 429) { trackForm('error', null, 'rate_limited'); toast.error(tx('Trop de demandes, réessayez dans quelques minutes')) }
      else { trackForm('error', null, 'failed'); toast.error(tx('Création échouée, réessayez')) }
    } finally {
      if (!leaving) { sending.current = false; setBusy(null) }
    }
  }

  async function google() {
    if (sending.current) return
    trackForm('google')
    const idErr = identityErrors()
    if (Object.keys(idErr).length) { show(idErr); return }
    sending.current = true
    setBusy('google')
    try {
      if (!(await saveShop())) return
      keepProfile()
      const { error } = await supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: window.location.origin + '/auth/callback' } })
      if (error) toast.error(error.message)
      else return   // leaving for Google
    } finally { sending.current = false; setBusy(null) }
  }

  return (
    <section className="flex flex-col gap-3">
      <h1 className="text-xl font-bold text-foreground">{tx('Créez votre compte')}</h1>
      <p className="-mt-1 text-sm text-muted-foreground">{tx('Pour que l’équipe Sellio vous appelle et prépare votre compte.')}</p>
      <form className="mt-2 flex flex-col gap-3" noValidate onSubmit={(e) => { e.preventDefault(); void create() }}>
        <p className="su-item flex items-center justify-between text-xs font-semibold uppercase tracking-wide text-muted-foreground" style={stagger(0)}>
          {tx('Votre boutique')}
          {passed && <span className="su-pop inline-flex items-center gap-1 normal-case tracking-normal text-brand"><Check className="h-3.5 w-3.5" /> {tx('Enregistré')}</span>}
        </p>
        <AField id="su-shopName" label={tx('Nom de la boutique')} error={err.shopName} i={1}>
          <input id="su-shopName" maxLength={60} autoComplete="organization" placeholder={tx('Ex. : Dar Lmesk')} value={v.shopName} readOnly={passed}
            onChange={(e) => set('shopName')(e.target.value)} className={cls('shopName') + lockedCls} />
        </AField>
        <div className="grid grid-cols-2 gap-3">
          <AField id="su-fullName" label={tx('Nom et prénom')} error={err.fullName} i={2}>
            <input id="su-fullName" maxLength={80} autoComplete="name" placeholder={tx('Ex. : Sara Amrani')} value={v.fullName} readOnly={passed}
              onChange={(e) => set('fullName')(e.target.value)} className={cls('fullName') + lockedCls} />
          </AField>
          <AField id="su-city" label={tx('Ville')} error={err.city} i={3}>
            <input id="su-city" maxLength={60} autoComplete="address-level2" placeholder={tx('Ex. : Casablanca')} value={v.city} readOnly={passed}
              onChange={(e) => set('city')(e.target.value)} className={cls('city') + lockedCls} />
          </AField>
        </div>
        <AField id="su-shopLink" label={tx('Instagram de votre boutique')} error={err.shopLink} i={4}>
          <div className="relative" dir="ltr">
            <span className="pointer-events-none absolute inset-y-0 left-3.5 flex items-center text-sm text-muted-foreground">@</span>
            <input id="su-shopLink" dir="ltr" maxLength={300} placeholder="maboutique" value={v.shopLink} readOnly={passed}
              autoCapitalize="none" autoCorrect="off" spellCheck={false}
              onChange={(e) => set('shopLink')(e.target.value)} className={`${cls('shopLink')}${lockedCls} pl-8`} />
          </div>
        </AField>

        <p className="su-item mt-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground" style={stagger(5)}>{tx('Votre compte')}</p>
        <AField id="su-phone" label={tx('Numéro WhatsApp')} error={err.phone} i={6}>
          <input id="su-phone" type="tel" dir="ltr" autoComplete="tel" inputMode="tel" placeholder={tx('06 ou 07…')} value={v.phone}
            onChange={(e) => set('phone')(e.target.value)} className={`${cls('phone')} rtl:text-right`} />
        </AField>
        <AField id="su-email" label={tx('Email')} error={err.email} i={7}>
          <input id="su-email" type="email" dir="ltr" autoComplete="email" inputMode="email" placeholder={tx('vous@exemple.com')} value={v.email}
            onChange={(e) => set('email')(e.target.value)} className={`${cls('email')} rtl:text-right`} />
        </AField>
        <AField id="su-password" label={tx('Mot de passe')} error={err.password} i={8}>
          <PasswordField id="su-password" invalid={!!err.password} value={v.password} onChange={set('password')} placeholder={tx('8 caractères minimum')} autoComplete="new-password" />
        </AField>
        <button type="submit" disabled={busy !== null} className={`${primaryBtn} su-item mt-2 py-3.5 text-base`} style={stagger(9)}>
          {busy === 'create' ? <Loader2 className="h-4 w-4 animate-spin" /> : tx('Créer mon compte')}
        </button>
        <p className="text-center text-xs text-muted-foreground">{tx('Vous vous connecterez avec votre numéro WhatsApp et ce mot de passe.')}</p>
      </form>
      {!inApp && <>
      <div className="flex items-center gap-3 text-xs text-muted-foreground">
        <span className="h-px flex-1 bg-border" /> {tx('ou')} <span className="h-px flex-1 bg-border" />
      </div>
      <button type="button" onClick={() => void google()} disabled={busy !== null}
        className="flex w-full items-center justify-center gap-3 rounded-xl border border-border bg-card py-3 text-sm font-semibold text-foreground shadow-sm transition hover:bg-muted/50">
        {busy === 'google' ? <Loader2 className="h-4 w-4 animate-spin" /> : <GoogleIcon />} {tx('Continuer avec Google')}
      </button>
      </>}
      <p className="text-center text-xs text-muted-foreground">
        {tx('Déjà un compte ?')}{' '}<a href="/login" className="font-medium text-brand hover:underline">{tx('Se connecter')}</a>
      </p>
      {/* A visitor who passed the quiz earlier on this device comes back straight here: he can answer again. */}
      {passed && (
        <button type="button" disabled={redoing} onClick={onRedo} className="text-center text-xs text-muted-foreground underline-offset-2 hover:text-foreground hover:underline">
          {tx('Modifier mes réponses au questionnaire')}
        </button>
      )}
    </section>
  )
}
