'use client'
// "Ma boutique", first pass: the store builder wizard with a live phone preview.
//   1 Que vendez-vous ? → 2 Type de site → 3 Thème → 4 Couleurs → 5 Marque et infos → 6 Catégories
//   → 7 Produits (each one in a category) → 8 Sections → 9 Messages automatiques → Terminer
// Each "Suivant" saves the step to the API (the store is created at the end of step 1).
// "Terminer" sets sections.setup_done, plays the congratulations screen, then « Voir ma boutique » /
// « Mettre en ligne ». From then on "Ma boutique" is a management space: Produits, Catégories,
// Pages, Apparence, Messages automatiques, Paramètres, with the status and the link on top.
import { useEffect, useMemo, useRef, useState } from 'react'
import { toast } from 'sonner'
import {
  ArrowLeft, ArrowRight, Check, ExternalLink, Eye, ImagePlus, Layers, Loader2, Package, PartyPopper, Pencil, Plus, Rocket, RotateCcw, Save, Trash2, X,
} from 'lucide-react'
import { createClient } from '@/lib/supabase'
import { useIsMobile } from '@/hooks/useIsMobile'
import {
  COLOR_LABELS, FONTS, FONTS_HREF, PALETTES, PROFILES, SETUP_DONE_KEY, SITE_TYPES, STATUS_LABEL, THEMES,
  filtersFor, presetSections, profileOf, sectionsFor, storeApi, ownerStoreUrl, storePreviewUrl, storeUrl, storeUrlParts, type ProfilePreset,
  type Category, type ColorKey, type Colors, type Product, type SiteType, type Store, type StoreProfile, type StoreStatus, type ThemeId,
} from '@/lib/store-api'
import { tx } from '@/lib/i18n'
import PhonePreview, { type PreviewData, type PreviewFocus } from './PhonePreview'
import PackEditor from './PackEditor'
import ProductEditor from './ProductEditor'
import SizeGuideBanner from './SizeGuideBanner'
import SizeGuidesPanel from './SizeGuidesPanel'
import { sizedProducts } from '@/lib/size-guide'
import { isSizeOption } from '@/lib/storefront'
import CategoriesStep from './CategoriesStep'
import MessagesStep from './MessagesStep'
import ActivateStep from './ActivateStep'
import Celebration from './Celebration'
import PagesPanel from './PagesPanel'
import ShippingSettings from './ShippingSettings'
import StoreVisitsCard from './StoreVisitsCard'
import { CopyButton, btn, card, chip, choice, h2, input, label, muted } from './ui'
import { contrastIssues, fixColors } from '@/lib/store-contrast'
import { priceView } from '@/lib/store-price'
import { packProblem, packsWith, withPackView } from '@/lib/store-packs'
import { HERO_MAX_OPACITY, heroImageOf, heroOf, type Hero } from '@/lib/store-hero'
import { IMAGE_SHAPE_CHOICES, imageDisplayOf, photoFrame, type ImageDisplay } from '@/lib/store-photos'
import { motionOf, type Motion } from '@/lib/store-motion'
import MotionPicker from './MotionPicker'
import OrderScenePicker from './OrderScenePicker'
import BannersEditor from './BannersEditor'
import { bannersOf, type Banner } from '@/lib/store-banners'
import { orderAnimationOn } from '@/lib/order-scene'
import { nicheLook } from '@/lib/niche-look'
import DomainPanel from './DomainPanel'
import { ANNOUNCEMENT_MAX, SOCIAL_LABELS, SOCIAL_NETWORKS, announcementLink, announcementOf, socialOf, socialUrlFromInput, type Announcement, type SocialNetwork } from '@/lib/store-extras'
import { sessionUser } from '@/lib/session-user'

const CATEGORIES = 5, PRODUCTS = 6, SECTIONS_STEP = 7, MESSAGES = 8
/**
 * The first pass: 3 steps, the product first (Dec 2026: 24 of 31 draft stores had no product after the 9-step
 * wizard). Values are bodyOf() indices; theme, colours, categories, sections and messages keep the niche's
 * defaults and are changed later in the tabs (Apparence, Catégories, Messages automatiques).
 */
const FLOW = [0, PRODUCTS, 4] as const
const FLOW_LABEL: Record<number, string> = { 0: 'Que vendez-vous ?', [PRODUCTS]: 'Votre premier produit', 4: 'Marque et infos' }
/** Where the phone preview goes when the merchant opens a step (data-pv ids of PhonePreview; 'top' = the header). */
const STEP_FOCUS: Record<number, string> = { 0: 'top', 1: 'top', 2: 'top', 3: 'hero', 4: 'top', 6: 'products' }
const OLD_ACTIVATE = 9 // the "Activer" screen of the previous wizard: a merchant saved there has finished it
const STEP_KEY = 'sellio-store-step-v2' // v2: Catégories became its own step (before Produits)

/** Tabs of the management space (after the first pass). */
const TABS = [
  { id: 'products', label: 'Produits' }, { id: 'categories', label: 'Catégories' }, { id: 'sizes', label: 'Guides des tailles' }, { id: 'pages', label: 'Pages' },
  { id: 'appearance', label: 'Apparence' }, { id: 'messages', label: 'Messages automatiques' }, { id: 'settings', label: 'Paramètres' },
] as const
type Tab = typeof TABS[number]['id']
const TAB_FOCUS: Partial<Record<Tab, string>> = { products: 'products', appearance: 'top', settings: 'top' }
const SLUG_RE = /^[a-z0-9](?:[a-z0-9-]{1,38}[a-z0-9])$/

interface Draft extends PreviewData {
  profile: StoreProfile; slug: string; hero: Hero; imageDisplay: ImageDisplay
  /** How blocks appear while scrolling (stores.motion, lib/store-motion.ts). */
  motion: Motion
  announcement: Announcement
  /** what the merchant typed (a URL or @name), '' = none */
  social: Record<SocialNetwork, string>
  /** The home slides (stores.banners, lib/store-banners.ts). */
  banners: Banner[]
}

function fromStore(s: Store | null, fallbackName: string): Draft {
  const profile = s?.profile ?? 'autre'
  return {
    profile, slug: s?.slug ?? '',
    name: s?.name ?? fallbackName, logoUrl: s?.logo_url ?? null,
    siteType: s?.site_type ?? profileOf(profile).siteType, theme: s?.theme ?? 'impact',
    colors: { ...PALETTES[0].colors, ...(s?.colors ?? {}) } as Colors, font: s?.font ?? FONTS[0].id,
    city: s?.city ?? '', deliveryText: s?.delivery_text ?? '', returnText: s?.return_text ?? '',
    sections: s?.sections && Object.keys(s.sections).length ? s.sections : presetSections(profile),
    whatsapp: s?.whatsapp ?? '',
    hero: heroOf(s?.hero), imageDisplay: imageDisplayOf(s?.image_display), motion: motionOf(s?.motion),
    announcement: { ...announcementOf(s?.announcement), link: announcementOf(s?.announcement).link ?? '' } as Announcement,
    social: socialDraft(s?.social),
    banners: bannersOf(s?.banners),
  }
}
const socialDraft = (v: unknown): Record<SocialNetwork, string> => {
  const x = socialOf(v)
  return { instagram: x.instagram ?? '', tiktok: x.tiktok ?? '', facebook: x.facebook ?? '' }
}

export default function StoreWizard() {
  const isMobile = useIsMobile()
  const [loading, setLoading] = useState(true)
  const [store, setStore] = useState<Store | null>(null)
  const [d, setD] = useState<Draft>(fromStore(null, ''))
  const [products, setProducts] = useState<Product[]>([])
  const [categories, setCategories] = useState<Category[]>([])
  const [step, setStep] = useState(0)
  const [saving, setSaving] = useState(false)
  const [showPreview, setShowPreview] = useState(false)
  /** The block of the store being edited: the phone preview scrolls to it (PhonePreview focus). */
  const [focus, setFocus] = useState<PreviewFocus | null>(null)
  const pointTo = (id: string | undefined) => { if (id) setFocus((f) => ({ id, n: (f?.n ?? 0) + 1 })) }
  /** A click or focus inside a form part marked data-preview="<block>" shows that block in the phone. */
  const followEdit = (e: React.SyntheticEvent) => {
    const el = e.target instanceof Element ? e.target.closest('[data-preview]') : null
    if (el) pointTo(el.getAttribute('data-preview') ?? undefined)
  }
  /** Product being edited: an id, or a new product in a category ('' = landing page, no category). */
  const [editing, setEditing] = useState<{ id: string | null; categoryId: string; pack?: boolean } | null>(null)
  const [uploadingLogo, setUploadingLogo] = useState(false)
  const logoRef = useRef<HTMLInputElement>(null)
  const [uploadingHero, setUploadingHero] = useState(false)
  const heroRef = useRef<HTMLInputElement>(null)
  /** 'wizard' the first time; 'manage' once the wizard was finished (sections.setup_done). */
  const [mode, setMode] = useState<'wizard' | 'manage'>('wizard')
  const [tab, setTab] = useState<Tab>('products')
  const [celebrate, setCelebrate] = useState(false)
  /** The « Voir ma boutique » / « Mettre en ligne » screen right after the congratulations. */
  const [justDone, setJustDone] = useState(false)

  useEffect(() => {
    (async () => {
      try {
        const supabase = createClient()
        const { data: { user } } = await sessionUser(supabase)
        const [s, tenant] = await Promise.all([
          storeApi.get(),
          user ? supabase.from('tenants').select('company_name, name').eq('id', user.id).maybeSingle().then((r) => r.data) : null,
        ])
        const tn = tenant as { company_name?: string | null; name?: string | null } | null
        const fallback = String(tn?.company_name || tn?.name || '').trim()
        setStore(s); setD(fromStore(s, fallback))
        if (s) {
          const [p, c] = await Promise.all([storeApi.products(), storeApi.categories()])
          setProducts(p); setCategories(c)
          let saved = NaN
          try { saved = Number(localStorage.getItem(STEP_KEY)) } catch {}
          const done = !!s.sections?.[SETUP_DONE_KEY] || s.status !== 'draft' || saved === OLD_ACTIVATE
          if (done) {
            setMode('manage')
            // Finished before the flag existed: write it, so every device opens the management space.
            if (!s.sections?.[SETUP_DONE_KEY]) storeApi.update({ sections: { ...(s.sections ?? {}), [SETUP_DONE_KEY]: true } }).then(setStore).catch(() => {})
            // Shortcuts of the « Démarrer » checklist: /store?ouvrir=produits | en-ligne (once: removed from the address).
            const open = new URLSearchParams(window.location.search).get('ouvrir')
            if (open === 'produits') setTab('products')
            if (open === 'en-ligne') goLive()
            if (open) window.history.replaceState(null, '', window.location.pathname)
          }
          // Where the merchant left off: no product yet → the product step, else the name and infos.
          setStep(p.some((x) => x.status === 'active') ? 4 : PRODUCTS)
        }
      } catch (e) { toast.error((e as Error).message) }
      finally { setLoading(false) }
    })()
  }, [])


  const set = (patch: Partial<Draft>) => setD((x) => ({ ...x, ...patch }))
  const activeProducts = products.filter((p) => p.status === 'active').length
  const status: StoreStatus = store?.status ?? 'draft'

  function pickProfile(p: StoreProfile) {
    const pre = profileOf(p)
    // A store being created starts with its niche's look (theme, palette, font: lib/niche-look.ts); an existing
    // store keeps the look its merchant chose.
    const look = nicheLook(p)
    const palette = PALETTES.find((x) => x.id === look.palette) ?? PALETTES[0]
    // The niche's sections, keeping the "wizard finished" flag.
    set({
      profile: p, siteType: pre.siteType, sections: { ...presetSections(p), ...(d.sections[SETUP_DONE_KEY] && { [SETUP_DONE_KEY]: true }) },
      ...(!store && { theme: look.theme, colors: { ...palette.colors }, font: look.font }),
    })
  }

  const needsCategories = d.siteType !== 'landing'

  /** Save what wizard step `at` changes; returns the saved store (null: nothing to save / refused). */
  async function persist(at: number): Promise<Store | null> {
    let s = store
    if (at === 0) {
      const body = { profile: d.profile, siteType: d.siteType, sections: d.sections }
      // A new store is created with its niche's look (pickProfile); an existing one keeps its own.
      s = s ? await storeApi.update(body) : await storeApi.create({ ...body, theme: d.theme, colors: d.colors, font: d.font, name: d.name.trim().length >= 2 ? d.name.trim() : tx('Ma boutique') })
      if (!store) { setD((x) => ({ ...x, slug: s!.slug, name: s!.name })); const [p, c] = await Promise.all([storeApi.products(), storeApi.categories()]); setProducts(p); setCategories(c) }
    } else if (!s) {
      toast.error(tx('Choisissez d’abord ce que vous vendez')); setStep(0); return null
    } else if (at === 1) s = await storeApi.update({ siteType: d.siteType })
    else if (at === 2) s = await storeApi.update({ theme: d.theme, motion: d.motion, sections: d.sections })
    else if (at === 3) {
      s = await storeApi.update({ colors: d.colors, font: d.font, hero: d.hero, imageDisplay: d.imageDisplay, banners: d.banners })
      // An older API (or the SQL not run yet) returns no image_display: keep the merchant's choice on screen.
      setD((x) => ({ ...x, hero: heroOf(s!.hero), ...(s!.image_display !== undefined && { imageDisplay: imageDisplayOf(s!.image_display) }) }))
    }
    else if (at === 4) {
      if (d.name.trim().length < 2) { toast.error(tx('Donnez un nom à la boutique')); return null }
      if (d.slug !== s.slug && !SLUG_RE.test(d.slug)) { toast.error(tx('Adresse invalide : 3 à 40 caractères, lettres, chiffres et tirets')); return null }
      const ann = d.announcement, annText = ann.text.replace(/\s+/g, ' ').trim(), annLink = (ann.link ?? '').trim()
      if (ann.enabled && !annText) { toast.error(tx('Écrivez le texte de l’annonce')); return null }
      if (annLink && !announcementLink(annLink)) { toast.error(tx('Lien de l’annonce invalide : une adresse https:// ou une page de la boutique (/…)')); return null }
      const badSocial = SOCIAL_NETWORKS.find((n) => d.social[n].trim() && !socialUrlFromInput(n, d.social[n]))
      if (badSocial) { toast.error(tx('Lien {0} invalide : collez l’adresse de votre page {0} ou votre @nom', [SOCIAL_LABELS[badSocial]])); return null }
      s = await storeApi.update({
        name: d.name.trim(), ...(d.slug !== s.slug && { slug: d.slug }), logoUrl: d.logoUrl, whatsapp: d.whatsapp.trim() || null,
        city: d.city.trim() || null, deliveryText: d.deliveryText.trim() || null, returnText: d.returnText.trim() || null,
        announcement: { enabled: ann.enabled, text: annText, link: annLink || null },
        social: { instagram: d.social.instagram.trim(), tiktok: d.social.tiktok.trim(), facebook: d.social.facebook.trim() },
      })
      setD((x) => ({
        ...x, whatsapp: s!.whatsapp ?? '', slug: s!.slug,
        // An older API (or the SQL not run yet) returns no announcement / social: keep what the merchant typed.
        ...(s!.announcement !== undefined && { announcement: { ...announcementOf(s!.announcement), link: announcementOf(s!.announcement).link ?? '' } }),
        ...(s!.social !== undefined && { social: socialDraft(s!.social) }),
      }))
    } else if (at === SECTIONS_STEP) s = await storeApi.update({ sections: d.sections })
    setStore(s)
    return s
  }

  /** Save what the current step changed, then go to `to`. */
  async function saveAndGo(to: number): Promise<boolean> {
    setSaving(true)
    try {
      if (!(await persist(step))) return false // refused (message already shown)
      setEditing(null)
      setStep(to)
      pointTo(STEP_FOCUS[to])
      // The product step opens straight on the product form when the store has none yet
      // (a catalogue without any category first asks for one: QuickCategory).
      // A store just created here: its products / categories were reloaded by persist(), read them fresh.
      const [prods, cats] = to === PRODUCTS && !store ? await Promise.all([storeApi.products(), storeApi.categories()]) : [products, categories]
      if (to === PRODUCTS && !prods.some((x) => x.status === 'active')) {
        const top = cats.filter((c) => !c.parent_id).sort((a, b) => a.position - b.position)[0]
        if (!needsCategories) setEditing({ id: null, categoryId: '' })
        else if (top) setEditing({ id: null, categoryId: top.id })
      }
      window.scrollTo({ top: 0, behavior: 'smooth' })
      return true
    } catch (e) { toast.error((e as Error).message); return false }
    finally { setSaving(false) }
  }

  /** Last step: mark the wizard as finished, then the congratulations screen. */
  async function finish() {
    setSaving(true)
    try {
      const s = await storeApi.update({ sections: { ...d.sections, [SETUP_DONE_KEY]: true } })
      setStore(s); set({ sections: s.sections ?? d.sections })
      setEditing(null)
      setCelebrate(true)
    } catch (e) { toast.error((e as Error).message) }
    finally { setSaving(false) }
  }

  /** Management space: save the fields of a tab (several wizard steps at once). */
  async function saveTab(steps: number[]) {
    setSaving(true)
    try {
      for (const at of steps) if (!(await persist(at))) return
      toast.success(tx('Modifications enregistrées'))
    } catch (e) { toast.error((e as Error).message) }
    finally { setSaving(false) }
  }

  /** « Mettre en ligne »: Paramètres, at the activation block. */
  function goLive() {
    setJustDone(false); setMode('manage'); setEditing(null); setTab('settings')
    setTimeout(() => document.getElementById('store-activation')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 150)
  }

  async function removeProduct(p: Product) {
    const packs = packsWith(p.id, products)
    if (!confirm(packs.length
      ? tx('Retirer « {0} » de la boutique ? Il fait partie de : {1}. Ces packs ne seront plus en vente tant que vous ne les modifiez pas.', [p.name, packs.map((x) => x.name).join(', ')])
      : tx('Retirer « {0} » de la boutique ?', [p.name]))) return
    try { await storeApi.archiveProduct(p.id); setProducts((x) => x.filter((y) => y.id !== p.id)) } catch (e) { toast.error((e as Error).message) }
  }

  async function uploadLogo(f: File | undefined) {
    if (!f) return
    setUploadingLogo(true)
    try { set({ logoUrl: await storeApi.uploadImage(f) }) }
    catch (e) { toast.error((e as Error).message) }
    finally { setUploadingLogo(false); if (logoRef.current) logoRef.current.value = '' }
  }

  /** Hero image: same upload as the logo and the product photos (the merchant's store-images folder). */
  async function uploadHero(f: File | undefined) {
    if (!f) return
    setUploadingHero(true)
    try { const url = await storeApi.uploadImage(f); setD((x) => ({ ...x, hero: { ...x.hero, image_url: url } })) }
    catch (e) { toast.error((e as Error).message) }
    finally { setUploadingHero(false); if (heroRef.current) heroRef.current.value = '' }
  }
  const setHero = (patch: Partial<Hero>) => setD((x) => ({ ...x, hero: { ...x.hero, ...patch } }))

  /** What the store shows: active products, the packs with their articles' photos and their real « au lieu de ». */
  const onSale = useMemo(() => withPackView(products).filter((p) => p.status === 'active'), [products])
  const preview = useMemo(() => <PhonePreview d={d} products={onSale} categories={categories} focus={focus} />, [d, onSale, categories, focus])

  const urlParts = storeUrlParts()
  const tops = categories.filter((c) => !c.parent_id).sort((a, b) => a.position - b.position)
  const childrenOf = (id: string) => categories.filter((c) => c.parent_id === id).sort((a, b) => a.position - b.position)
  const known = new Set(categories.map((c) => c.id))
  /** Clothes and shoes, or any product already sold in sizes: the store has size guides. */
  const hasSizes = sectionsFor(d.profile, d.siteType).some((s) => s.id === 'size_guide') || sizedProducts(products, isSizeOption).length > 0
  /** A pack needs products already on sale. */
  const canPack = products.some((p) => !p.pack && p.status === 'active' && (p.store_variants?.length ?? 0) > 0)

  if (loading) return <div style={{ padding: 60, textAlign: 'center', color: 'var(--text-muted)' }}>{tx('Chargement...')}</div>

  /** Categories first: opens the categories (wizard step or management tab). */
  /** Categories tab (management space; the first pass has no categories step: QuickCategory creates one). */
  const toCategories = () => setTab('categories')
  /** « Ajouter un produit » from a category: the product editor, in that category. */
  async function addProductIn(categoryId: string) {
    if (mode === 'manage') { setTab('products'); setEditing({ id: null, categoryId }); return }
    if (await saveAndGo(PRODUCTS)) setEditing({ id: null, categoryId })
  }

  /** Body of wizard step `i` (the management tabs reuse them). */
  const bodyOf = (i: number) => {
    switch (i) {
      case 0: return (
        <Section title={tx('Que vendez-vous ?')} hint={tx('Nous préparons les sections, les filtres et les champs produit de votre niche. Vous pourrez tout changer.')}>
          <div style={{ display: 'grid', gridTemplateColumns: isMobile ? 'repeat(2, minmax(0, 1fr))' : 'repeat(auto-fill, minmax(170px, 1fr))', gap: 10 }}>
            {PROFILES.map((p) => <NicheCard key={p.id} p={p} on={d.profile === p.id} onPick={() => pickProfile(p.id)} />)}
          </div>
          {store && store.profile !== d.profile && <p style={{ ...muted, fontSize: 12, marginTop: 10, color: 'var(--warning)' }}>{tx('Changer de niche remet le type de site et les sections proposés pour cette niche.')}</p>}
        </Section>
      )
      case 1: return (
        <Section title={tx('Type de site')} hint={tx('Une landing page pour vendre un produit avec la pub, une boutique pour un catalogue, ou les deux.')}>
          <div style={grid}>
            {SITE_TYPES.map((s) => (
              <button key={s.id} type="button" onClick={() => set({ siteType: s.id as SiteType })} style={choice(d.siteType === s.id)} aria-pressed={d.siteType === s.id}>
                <div style={{ fontWeight: 700, fontSize: 14 }}>{tx(s.label)}</div>
                <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>{tx(s.hint)}</div>
              </button>
            ))}
          </div>
        </Section>
      )
      case 2: return (
        <Section title={tx('Thème')} hint={tx('La mise en page de votre boutique. Les couleurs viennent à l’étape suivante.')}>
          <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : 'repeat(2, 1fr)', gap: 12 }}>
            {THEMES.map((t) => (
              <button key={t.id} type="button" onClick={() => set({ theme: t.id as ThemeId })} style={{ ...choice(d.theme === t.id), padding: 10 }} aria-pressed={d.theme === t.id}>
                <div style={{ height: 250, overflow: 'hidden', display: 'flex', justifyContent: 'center', pointerEvents: 'none' }}>
                  <div style={{ transform: 'scale(0.42)', transformOrigin: 'top center' }}>
                    <PhonePreview d={{ ...d, theme: t.id as ThemeId }} products={onSale} categories={categories} />
                  </div>
                </div>
                <div style={{ fontWeight: 700, fontSize: 14, marginTop: 6 }}>{tx(t.label)}</div>
                <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{tx(t.hint)}</div>
              </button>
            ))}
          </div>
          <MotionPicker value={d.motion} onChange={(motion) => set({ motion })} />
          <OrderScenePicker on={orderAnimationOn(d.sections)} onChange={(on) => set({ sections: { ...d.sections, order_animation: on } })}
            store={{ id: store?.id ?? '', slug: d.slug, name: d.name || tx('Ma boutique'), profile: d.profile, site_type: d.siteType, theme: d.theme, colors: d.colors, font: d.font, logo_url: d.logoUrl,
              whatsapp: null, city: null, delivery_text: null, return_text: null, sections: d.sections, status: 'draft' }} />
        </Section>
      )
      case 3: return (
        <Section title={tx('Couleurs')} hint={tx('Choisissez une palette, puis ajustez chaque couleur si vous voulez.')}>
          <div style={{ display: 'grid', gridTemplateColumns: isMobile ? 'repeat(2, 1fr)' : 'repeat(3, 1fr)', gap: 10 }}>
            {PALETTES.map((p) => {
              const on = (Object.keys(p.colors) as ColorKey[]).every((k) => d.colors[k] === p.colors[k])
              return (
                <button key={p.id} type="button" onClick={() => set({ colors: { ...p.colors } })} style={{ ...choice(on), padding: 10 }} aria-pressed={on}>
                  <div style={{ display: 'flex', height: 26, borderRadius: 6, overflow: 'hidden', border: '1px solid var(--border)' }}>
                    {(['primary', 'button', 'secondary', 'background', 'text'] as ColorKey[]).map((k) => <div key={k} style={{ flex: 1, background: p.colors[k] }} />)}
                  </div>
                  <div style={{ fontSize: 12.5, fontWeight: 600, marginTop: 6 }}>{tx(p.label)}</div>
                </button>
              )
            })}
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))', gap: 10, marginTop: 16 }}>
            {(Object.keys(COLOR_LABELS) as ColorKey[]).map((k) => (
              <label key={k} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: 8, borderRadius: 10, border: '1px solid var(--border)', background: 'var(--bg)', cursor: 'pointer' }}>
                <input type="color" value={d.colors[k]} onChange={(e) => set({ colors: { ...d.colors, [k]: e.target.value.toLowerCase() } })}
                  style={{ width: 30, height: 30, border: 'none', background: 'none', padding: 0, cursor: 'pointer' }} />
                <span style={{ fontSize: 12.5, color: 'var(--text)' }}>{tx(COLOR_LABELS[k])}</span>
              </label>
            ))}
          </div>
          <ContrastWarnings colors={d.colors} onFix={() => set({ colors: fixColors(d.colors) })} />
          {d.siteType !== 'landing' && (
            <div data-preview="hero"><HeroSettings hero={d.hero} effectiveImage={heroImageOf(d.hero, products.filter((p) => p.status === 'active'), d.logoUrl)}
              photos={[...new Set(products.filter((p) => p.status === 'active').flatMap((p) => p.images ?? []))].slice(0, 12)}
              uploading={uploadingHero} onUpload={() => heroRef.current?.click()} onChange={setHero} /></div>
          )}
          <input ref={heroRef} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={(e) => uploadHero(e.target.files?.[0])} />
          {d.siteType !== 'landing' && <BannersEditor value={d.banners} onChange={(banners) => set({ banners })} categories={categories} products={products} upload={storeApi.uploadImage} />}
          <div data-preview="products"><PhotoSettings value={d.imageDisplay} theme={d.theme} sample={products.find((p) => p.status === 'active' && p.images?.[0])?.images[0] ?? null}
            onChange={(patch) => set({ imageDisplay: { ...d.imageDisplay, ...patch } })} /></div>
          <span style={{ ...label, marginTop: 16 }}>{tx('Police')}</span>
          <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : 'repeat(3, 1fr)', gap: 10 }}>
            {FONTS.map((f) => (
              <button key={f.id} type="button" onClick={() => set({ font: f.id })} style={choice(d.font === f.id)} aria-pressed={d.font === f.id}>
                <div style={{ fontFamily: f.css, fontSize: 18, fontWeight: 700 }}>{d.name || 'Aa'}</div>
                <div style={{ fontFamily: f.css, fontSize: 12, color: 'var(--text-muted)' }}>{f.label} · مرحبا</div>
              </button>
            ))}
          </div>
        </Section>
      )
      case 4: return (
        <Section title={tx('Marque et infos')} hint={tx('Ce que vos clients voient en haut de la boutique et avant de commander.')}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 12 }}>
            <div data-preview="top">
              <span style={label}>{tx('Nom de la boutique')}</span>
              <input value={d.name} onChange={(e) => set({ name: e.target.value })} maxLength={60} style={input} />
            </div>
            <div>
              <span style={label}>{tx('Adresse de la boutique')}</span>
              <div style={{ display: 'flex', alignItems: 'center', gap: 4 }} dir="ltr">
                {urlParts.before && <span style={{ fontSize: 12, color: 'var(--text-muted)', whiteSpace: 'nowrap', maxWidth: 160, overflow: 'hidden', textOverflow: 'ellipsis' }}>{urlParts.before}</span>}
                <input value={d.slug} disabled={status === 'online'} onChange={(e) => set({ slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 40) })} style={input} />
                {urlParts.after && <span style={{ fontSize: 12, color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>{urlParts.after}</span>}
              </div>
              {status === 'online' && <p style={{ ...muted, fontSize: 11, marginTop: 4 }}>{tx('L’adresse d’une boutique en ligne ne peut plus changer')}</p>}
            </div>
            <div data-preview="top">
              <span style={label}>{tx('Logo (facultatif)')}</span>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                {d.logoUrl
                  ? <img src={d.logoUrl} alt="" style={{ width: 44, height: 44, borderRadius: 10, objectFit: 'cover', border: '1px solid var(--border)' }} />
                  : <div style={{ width: 44, height: 44, borderRadius: 10, border: '1px dashed var(--border)' }} />}
                <button type="button" onClick={() => logoRef.current?.click()} disabled={uploadingLogo} style={btn('ghost', uploadingLogo)}>
                  {uploadingLogo ? <Loader2 size={14} className="animate-spin" /> : <ImagePlus size={14} />} {d.logoUrl ? tx('Changer') : tx('Ajouter')}
                </button>
                {d.logoUrl && <button type="button" onClick={() => set({ logoUrl: null })} style={btn('ghost')} aria-label={tx('Retirer')}><X size={14} /></button>}
                <input ref={logoRef} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={(e) => uploadLogo(e.target.files?.[0])} />
              </div>
            </div>
            <div data-preview="whatsapp_button">
              <span style={label}>{tx('WhatsApp de la boutique')}</span>
              <input type="tel" dir="ltr" placeholder="06 12 34 56 78" value={d.whatsapp} onChange={(e) => set({ whatsapp: e.target.value })} style={input} />
            </div>
            <div data-preview="delivery">
              <span style={label}>{tx('Ville')}</span>
              <input value={d.city} onChange={(e) => set({ city: e.target.value })} maxLength={60} style={input} />
            </div>
            <div data-preview="delivery" style={{ gridColumn: '1 / -1' }}>
              <span style={label}>{tx('Livraison')}</span>
              <textarea rows={2} value={d.deliveryText} onChange={(e) => set({ deliveryText: e.target.value })} maxLength={1000}
                placeholder={tx('Ex : Livraison partout au Maroc en 24 à 72 h. Paiement à la livraison.')} style={{ ...input, resize: 'vertical' }} />
            </div>
            <div data-preview="delivery" style={{ gridColumn: '1 / -1' }}>
              <span style={label}>{tx('Retours')}</span>
              <textarea rows={2} value={d.returnText} onChange={(e) => set({ returnText: e.target.value })} maxLength={1000}
                placeholder={tx('Ex : Échange possible sous 7 jours si le produit n’a pas été utilisé.')} style={{ ...input, resize: 'vertical' }} />
            </div>
            <div data-preview="top" style={{ gridColumn: '1 / -1', borderTop: '1px solid var(--border)', paddingTop: 14 }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, fontWeight: 600, color: 'var(--text)', cursor: 'pointer' }}>
                <input type="checkbox" checked={d.announcement.enabled} onChange={(e) => set({ announcement: { ...d.announcement, enabled: e.target.checked } })} />
                {tx('Barre d’annonce en haut de la boutique')}
              </label>
              <p style={{ ...muted, fontSize: 12, margin: '4px 0 8px' }}>{tx('Un message court sur toutes les pages, par exemple une promotion ou un délai de livraison.')}</p>
              {d.announcement.enabled && (
                <div style={{ display: 'grid', gap: 8 }}>
                  <div>
                    <input value={d.announcement.text} maxLength={ANNOUNCEMENT_MAX} onChange={(e) => set({ announcement: { ...d.announcement, text: e.target.value } })}
                      placeholder={tx('Ex : Livraison gratuite dès 300 DH')} style={input} aria-label={tx('Texte de l’annonce')} />
                    <p style={{ ...muted, fontSize: 11, margin: '3px 0 0', textAlign: 'end' }}>{d.announcement.text.length}/{ANNOUNCEMENT_MAX}</p>
                  </div>
                  <div>
                    <span style={label}>{tx('Lien (facultatif)')}</span>
                    <input dir="ltr" value={d.announcement.link ?? ''} onChange={(e) => set({ announcement: { ...d.announcement, link: e.target.value } })}
                      placeholder="/products/… ou https://…" style={input} />
                  </div>
                </div>
              )}
            </div>
            <div data-preview="footer" style={{ gridColumn: '1 / -1', borderTop: '1px solid var(--border)', paddingTop: 14 }}>
              <span style={label}>{tx('Réseaux sociaux (facultatif)')}</span>
              <p style={{ ...muted, fontSize: 12, margin: '0 0 8px' }}>{tx('Collez le lien de votre page ou votre @nom. Les icônes s’affichent en bas de la boutique.')}</p>
              <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : 'repeat(3, 1fr)', gap: 8 }}>
                {SOCIAL_NETWORKS.map((n) => (
                  <div key={n}>
                    <span style={{ ...label, fontSize: 12 }}>{SOCIAL_LABELS[n]}</span>
                    <input dir="ltr" value={d.social[n]} onChange={(e) => set({ social: { ...d.social, [n]: e.target.value } })} placeholder="@votreboutique" maxLength={200} style={input} />
                  </div>
                ))}
              </div>
            </div>
          </div>
        </Section>
      )
      case CATEGORIES: return (
        <CategoriesStep profile={d.profile} siteType={d.siteType} categories={categories} onChange={setCategories}
          preview={d} products={onSale} onAddProduct={addProductIn} />
      )
      case PRODUCTS: return (
        <Section title={tx('Produits')} hint={needsCategories ? tx('Ajoutez vos produits dans leurs catégories, avec leurs options, prix et stock.') : tx('Ajoutez votre produit avec ses options, prix et stock.')}>
          {editing && (editing.pack || products.find((p) => p.id === editing.id)?.pack) ? (
            <PackEditor key={editing.id ?? 'new-pack'} pack={products.find((p) => p.id === editing.id) ?? null} initialCategoryId={editing.categoryId}
              products={products} categories={categories} requireCategory={needsCategories}
              onProduct={(p) => setProducts((x) => x.map((y) => (y.id === p.id ? p : y)))}
              onClose={() => setEditing(null)}
              onSaved={async () => { setEditing(null); try { setProducts(await storeApi.products()) } catch {} }} />
          ) : editing ? (
            <ProductEditor key={editing.id ?? `new:${editing.categoryId}`} productId={editing.id} initialCategoryId={editing.categoryId}
              profile={d.profile} categories={categories} requireCategory={needsCategories}
              products={products} onProduct={(p) => setProducts((x) => x.map((y) => (y.id === p.id ? p : y)))}
              onClose={() => setEditing(null)}
              onSaved={async () => { setEditing(null); try { setProducts(await storeApi.products()) } catch {} }} />
          ) : !needsCategories ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <SizeGuideBanner products={products} categories={categories} onProducts={setProducts} />
              {products.map((p) => <ProductRow key={p.id} p={p} all={products} onEdit={() => setEditing({ id: p.id, categoryId: p.category_id ?? '' })} onRemove={() => removeProduct(p)} />)}
              {products.length === 0 && <p style={muted}>{tx('Aucun produit pour l’instant.')}</p>}
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button type="button" onClick={() => setEditing({ id: null, categoryId: '' })} style={btn('primary')}>+ {tx('Ajouter un produit')}</button>
                {canPack && <button type="button" onClick={() => setEditing({ id: null, categoryId: '', pack: true })} style={btn('ghost')}><Layers size={14} /> {tx('Créer un pack')}</button>}
              </div>
            </div>
          ) : categories.length === 0 ? (
            <QuickCategory profile={d.profile} onMore={mode === 'manage' ? toCategories : undefined}
              onCreated={(c) => { setCategories([c]); setEditing({ id: null, categoryId: c.id }) }} />
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <SizeGuideBanner products={products} categories={categories} onProducts={setProducts} />
              {canPack && (
                <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap', padding: 14, borderRadius: 12, border: '1px solid var(--border)', background: 'color-mix(in srgb, var(--brand) 6%, transparent)' }}>
                  <Layers size={20} style={{ color: 'var(--brand)', flexShrink: 0 }} />
                  <div style={{ flex: '1 1 220px' }}>
                    <strong style={{ fontSize: 14, color: 'var(--text)' }}>{tx('Vendez plusieurs produits en un seul pack')}</strong>
                    <p style={{ ...muted, fontSize: 12.5 }}>{tx('Réunissez des produits que vous avez déjà, avec un seul prix. Le client choisit sa taille pour chaque article.')}</p>
                  </div>
                  <button type="button" onClick={() => setEditing({ id: null, categoryId: '', pack: true })} style={btn('primary')}><Plus size={14} /> {tx('Créer un pack')}</button>
                </div>
              )}
              {tops.flatMap((t) => [t, ...childrenOf(t.id)]).map((cat) => {
                const list = products.filter((p) => p.category_id === cat.id)
                return (
                  <div key={cat.id} style={{ marginInlineStart: cat.parent_id ? 18 : 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 6 }}>
                      <strong style={{ fontSize: cat.parent_id ? 13 : 14, color: 'var(--text)' }}>{cat.name} <span style={{ fontWeight: 400, color: 'var(--text-muted)' }}>({list.length})</span></strong>
                      <button type="button" onClick={() => setEditing({ id: null, categoryId: cat.id })} style={{ ...btn('ghost'), padding: '6px 10px' }}>
                        <Plus size={13} /> {tx('Ajouter un produit')}
                      </button>
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                      {list.map((p) => <ProductRow key={p.id} p={p} all={products} onEdit={() => setEditing({ id: p.id, categoryId: cat.id })} onRemove={() => removeProduct(p)} />)}
                      {list.length === 0 && <p style={{ ...muted, fontSize: 12 }}>{tx('Aucun produit dans cette catégorie.')}</p>}
                    </div>
                  </div>
                )
              })}
              {products.some((p) => !p.category_id || !known.has(p.category_id)) && (
                <div>
                  <strong style={{ fontSize: 14, color: 'var(--warning)' }}>{tx('À ranger dans une catégorie')}</strong>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 6 }}>
                    {products.filter((p) => !p.category_id || !known.has(p.category_id)).map((p) => (
                      <ProductRow key={p.id} p={p} all={products} onEdit={() => setEditing({ id: p.id, categoryId: '' })} onRemove={() => removeProduct(p)} />
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </Section>
      )
      case SECTIONS_STEP: return (
        <Section title={tx('Sections')} hint={tx('Les sections de votre niche. Choisissez ce qui s’affiche sur la boutique : l’essentiel est déjà coché.')}>
          <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr', gap: 8 }}>
            {sectionsFor(d.profile, d.siteType).map((s) => (
              <Toggle key={s.id} preview={s.id} on={!!d.sections[s.id]} title={tx(s.label)} hint={tx(s.hint)} onChange={(v) => set({ sections: { ...d.sections, [s.id]: v } })} />
            ))}
          </div>
          {d.siteType !== 'landing' && filtersFor(d.profile).length > 0 && (<>
            <span style={{ ...label, marginTop: 16 }}>{tx('Filtres du catalogue')}</span>
            <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr', gap: 8 }}>
              {filtersFor(d.profile).map((f) => <Toggle key={f.id} preview="filters" on={!!d.sections[f.id]} title={tx(f.label)} onChange={(v) => set({ sections: { ...d.sections, [f.id]: v } })} />)}
            </div>
          </>)}
        </Section>
      )
      case MESSAGES: return (
        <MessagesStep storeName={d.name} slug={d.slug} whatsapp={store?.whatsapp ?? null} products={onSale}
          onEditWhatsapp={() => (mode === 'manage' ? setTab('settings') : saveAndGo(4))} />
      )
      default: return null
    }
  }

  const activate = <ActivateStep slug={d.slug} activeProducts={activeProducts} onStatus={(st) => setStore((s) => (s && s.status !== st ? { ...s, status: st } : s))} />
  const saved = fromStore(store, d.name)
  const changed = (keys: (keyof Draft)[]) => keys.some((k) => JSON.stringify(d[k]) !== JSON.stringify(saved[k]))
  const saveBar = (steps: number[], keys: (keyof Draft)[]) => {
    const dirty = changed(keys)
    return (
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 10, marginTop: 16, flexWrap: 'wrap' }}>
        {dirty && <span style={{ fontSize: 12, color: 'var(--warning)' }}>{tx('Modifications non enregistrées')}</span>}
        <button type="button" onClick={() => saveTab(steps)} disabled={saving || !dirty} style={btn('primary', saving || !dirty)}>
          {saving ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />} {tx('Enregistrer')}
        </button>
      </div>
    )
  }

  /** Body of a management tab. */
  const tabBody = (() => {
    switch (tab) {
      case 'products': return bodyOf(PRODUCTS)
      case 'categories': return bodyOf(CATEGORIES)
      case 'sizes': return <SizeGuidesPanel products={products} categories={categories} onProducts={setProducts} />
      case 'pages': return (<>
        <PagesPanel slug={d.slug} siteType={d.siteType} products={products} onSiteType={(siteType) => set({ siteType })} />
        {saveBar([1], ['siteType'])}
      </>)
      case 'appearance': return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {bodyOf(2)}{bodyOf(3)}{bodyOf(SECTIONS_STEP)}
          {saveBar([2, 3, SECTIONS_STEP], ['theme', 'motion', 'colors', 'font', 'hero', 'imageDisplay', 'banners', 'sections'])}
        </div>
      )
      case 'messages': return bodyOf(MESSAGES)
      case 'settings': return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div>{bodyOf(4)}{saveBar([4], ['name', 'slug', 'logoUrl', 'whatsapp', 'city', 'deliveryText', 'returnText', 'announcement', 'social'])}</div>
          <ShippingSettings />
          <div id="store-domain" style={{ scrollMarginTop: 16 }}><DomainPanel api={storeApi.domain} /></div>
          <div id="store-activation" style={{ scrollMarginTop: 16 }}>{activate}</div>
          <div style={card}>
            <h2 style={h2}>{tx('Assistant de création')}</h2>
            <p style={{ ...muted, marginBottom: 12 }}>{tx('Repassez par toutes les étapes, par exemple pour changer de niche. Ce qui est enregistré est gardé.')}</p>
            <button type="button" onClick={() => { setEditing(null); setStep(0); setMode('wizard'); window.scrollTo({ top: 0 }) }} style={btn('ghost')}><RotateCcw size={14} /> {tx('Refaire l’assistant')}</button>
          </div>
        </div>
      )
    }
  })()

  /** Position in the 3-step first pass. */
  const pos = Math.max(0, (FLOW as readonly number[]).indexOf(step))
  const ownPhone = mode === 'manage' ? tab === 'categories' && needsCategories : step === CATEGORIES && needsCategories
  // Phone: a floating « Aperçu » button, always in reach while scrolling the form, opens the preview over the page.
  const sidePreview = ownPhone ? null : isMobile ? (<>
    {!showPreview && (
      <button type="button" onClick={() => setShowPreview(true)} style={{
        ...btn('primary'), position: 'fixed', bottom: 'calc(16px + env(safe-area-inset-bottom))', insetInlineEnd: 16, zIndex: 90,
        borderRadius: 999, padding: '10px 16px', boxShadow: '0 8px 24px rgba(0,0,0,.22)',
      }}><Eye size={16} /> {tx('Aperçu')}</button>
    )}
    {showPreview && (
      <div role="dialog" aria-modal="true" aria-label={tx('Aperçu en direct')} onClick={() => setShowPreview(false)}
        style={{ position: 'fixed', inset: 0, zIndex: 130, background: 'rgba(20,20,26,.55)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 12, padding: 12 }}>
        <div onClick={(e) => e.stopPropagation()}>{preview}</div>
        <button type="button" onClick={() => setShowPreview(false)} style={{ ...btn('ghost'), background: 'var(--card)' }}><X size={14} /> {tx('Fermer l’aperçu')}</button>
      </div>
    )}
  </>) : (
    // Stays in view while the form scrolls (the page scrolls: app/(dashboard)/store/page.tsx), under the dashboard's top bar.
    <div style={{ position: 'sticky', top: 'calc(var(--topbar-h) + 16px)' }}>
      {preview}
      <p style={{ fontSize: 11, color: 'var(--text-muted)', textAlign: 'center', marginTop: 8 }}>{tx('Aperçu en direct')}</p>
    </div>
  )
  const layout = (main: React.ReactNode) => (
    <div style={{ display: 'grid', gridTemplateColumns: isMobile || ownPhone ? '1fr' : 'minmax(0, 1fr) 320px', gap: 24, alignItems: 'start' }}>
      <div style={{ minWidth: 0 }} onFocusCapture={followEdit} onPointerDownCapture={followEdit}>{main}</div>
      {sidePreview}
    </div>
  )

  return (
    <div data-guide="store-builder" style={{ padding: isMobile ? 12 : 24, paddingBottom: isMobile && !ownPhone ? 80 : undefined }}>
      <link rel="stylesheet" href={FONTS_HREF} precedence="default" />
      {celebrate && <Celebration name={d.name} logoUrl={d.logoUrl} colors={d.colors} font={d.font} onDone={() => { setCelebrate(false); setMode('manage'); setTab('products'); setJustDone(true); window.scrollTo({ top: 0 }) }} />}

      {/* Status + link */}
      {store && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 14 }}>
          <span style={{ fontSize: 12, fontWeight: 700, padding: '4px 10px', borderRadius: 999, color: STATUS_LABEL[status].color, border: `1px solid ${STATUS_LABEL[status].color}` }}>
            {tx(STATUS_LABEL[status].label)}
          </span>
          <a href={status === 'online' ? ownerStoreUrl(store.slug) : storePreviewUrl(store.slug)} target="_blank" rel="noreferrer" dir="ltr" style={{ fontSize: 12, color: 'var(--brand)', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
            {storeUrl(store.slug).replace(/^https?:\/\//, '')} <ExternalLink size={12} />
          </a>
          {mode === 'manage' && <CopyButton text={storeUrl(store.slug)} label={tx('Copier le lien')} />}
          {status !== 'online' && <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>{tx('(aperçu visible par vous seul)')}</span>}
          {mode === 'manage' && status === 'draft' && !justDone && (
            <button type="button" onClick={goLive} style={{ ...btn('primary'), marginInlineStart: 'auto', padding: '8px 14px' }}><Rocket size={14} /> {tx('Mettre en ligne')}</button>
          )}
        </div>
      )}

      {mode === 'manage' ? (<>
        {justDone && store && (
          <div style={{ ...card, marginBottom: 16, borderColor: 'var(--brand)', display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap' }}>
            <PartyPopper size={26} style={{ color: 'var(--brand)', flexShrink: 0 }} aria-hidden />
            <div style={{ flex: 1, minWidth: 200 }}>
              <h2 style={h2}>{tx('Votre boutique est prête')}</h2>
              <p style={muted}>{status === 'online' ? tx('Elle est en ligne : partagez son lien.') : tx('Regardez-la comme vos clients, puis mettez-la en ligne quand vous voulez.')}</p>
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <a href={status === 'online' ? ownerStoreUrl(store.slug) : storePreviewUrl(store.slug)} target="_blank" rel="noreferrer" style={{ ...btn('ghost'), textDecoration: 'none' }}><ExternalLink size={14} /> {tx('Voir ma boutique')}</a>
              {status === 'draft' && <button type="button" onClick={goLive} style={btn('primary')}><Rocket size={14} /> {tx('Mettre en ligne')}</button>}
              <button type="button" onClick={() => setJustDone(false)} style={btn('ghost')} aria-label={tx('Fermer')}><X size={14} /></button>
            </div>
          </div>
        )}

        {status === 'online' && <StoreVisitsCard />}

        {/* Management tabs */}
        <div role="tablist" style={{ display: 'flex', gap: 6, overflowX: 'auto', paddingBottom: 6, marginBottom: 16, borderBottom: '1px solid var(--border)' }}>
          {TABS.filter((t) => t.id !== 'sizes' || hasSizes).map((t) => {
            const on = t.id === tab
            return (
              <button key={t.id} type="button" role="tab" aria-selected={on} disabled={!!editing && t.id !== 'products'} onClick={() => { setTab(t.id); pointTo(TAB_FOCUS[t.id]) }}
                style={{
                  flexShrink: 0, padding: '8px 14px', fontSize: 13, fontWeight: 600, background: 'none', border: 'none', cursor: 'pointer',
                  borderBottom: `2px solid ${on ? 'var(--brand)' : 'transparent'}`, color: on ? 'var(--brand)' : 'var(--text)', marginBottom: -7,
                  opacity: editing && t.id !== 'products' ? 0.5 : 1,
                }}>
                {tx(t.label)}
              </button>
            )
          })}
        </div>
        {layout(tabBody)}
      </>) : (<>
        {/* Stepper */}
        <div style={{ display: 'flex', gap: 6, overflowX: 'auto', paddingBottom: 6, marginBottom: 16 }}>
          {FLOW.map((at, i) => {
            const on = at === step, done = !!store && i < pos
            const reachable = !!store || i === 0
            return (
              <button key={at} type="button" disabled={!reachable || saving || !!editing} onClick={() => { if (at !== step) saveAndGo(at) }}
                style={{
                  flexShrink: 0, display: 'inline-flex', alignItems: 'center', gap: 6, padding: '6px 12px', borderRadius: 999, fontSize: 12, fontWeight: 600,
                  border: `1px solid ${on ? 'var(--brand)' : 'var(--border)'}`, background: on ? 'var(--brand)' : 'var(--card)',
                  color: on ? '#fff' : reachable ? 'var(--text)' : 'var(--text-muted)', cursor: reachable ? 'pointer' : 'not-allowed', opacity: reachable ? 1 : 0.6,
                }}>
                {done ? <Check size={12} /> : <span>{i + 1}</span>} {tx(FLOW_LABEL[at])}
              </button>
            )
          })}
        </div>

        {layout(<>
          <div style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 6 }}>{tx('Étape {0} sur {1}', [pos + 1, FLOW.length])}</div>
          {pos === FLOW.length - 1 && (
            <p style={{ ...muted, fontSize: 12, marginBottom: 10 }}>{tx('Thème, couleurs et sections sont déjà choisis pour votre niche : vous pourrez tout changer ensuite dans Apparence.')}</p>
          )}
          {bodyOf(step)}
          <div style={{ display: 'flex', gap: 8, marginTop: 16, justifyContent: 'space-between' }}>
            <button type="button" onClick={() => saveAndGo(FLOW[pos - 1])} disabled={pos === 0 || saving} style={btn('ghost', pos === 0 || saving)}><ArrowLeft size={14} /> {tx('Retour')}</button>
            {pos === FLOW.length - 1 ? (
              <button type="button" onClick={finish} disabled={saving || !!editing} style={btn('primary', saving || !!editing)}>
                {saving ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />} {tx('Terminer')}
              </button>
            ) : (
              <button type="button" onClick={() => saveAndGo(FLOW[pos + 1])} disabled={saving || !!editing} style={btn('primary', saving || !!editing)}>
                {saving && <Loader2 size={14} className="animate-spin" />} {tx('Suivant')} <ArrowRight size={14} />
              </button>
            )}
          </div>
        </>)}
      </>)}
    </div>
  )
}

const grid: React.CSSProperties = { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 10 }

/** Step 1 card: the niche photo (public/store-niches/<id>.webp), or its colour + icon until the photo is there. */
function NicheCard({ p, on, onPick }: { p: ProfilePreset; on: boolean; onPick: () => void }) {
  const [broken, setBroken] = useState(false)
  return (
    <button type="button" onClick={onPick} aria-pressed={on} style={{ ...choice(on), padding: 0, overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
      <div style={{ position: 'relative', height: 96, width: '100%', background: `linear-gradient(135deg, ${p.tint}, color-mix(in srgb, ${p.tint} 55%, #ffffff))`, display: 'grid', placeItems: 'center' }}>
        {!broken
          ? <img src={p.photo} alt="" onError={() => setBroken(true)} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }} />
          : <p.icon size={34} strokeWidth={1.8} color="#FFFFFF" aria-hidden />}
        {on && <span style={{ position: 'absolute', top: 6, insetInlineEnd: 6, width: 22, height: 22, borderRadius: 999, background: 'var(--brand)', color: '#fff', display: 'grid', placeItems: 'center' }}><Check size={13} /></span>}
      </div>
      <div style={{ padding: '8px 10px 10px' }}>
        <div style={{ fontWeight: 700, fontSize: 13.5 }}>{tx(p.label)}</div>
        <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 2, lineHeight: 1.35 }}>{tx(p.hint)}</div>
      </div>
    </button>
  )
}

/**
 * A catalogue with no category yet: one tap on a niche suggestion (or a typed name) creates the category and opens
 * the product form in it, so the first product is never more than one step away.
 */
function QuickCategory({ profile, onCreated, onMore }: { profile: StoreProfile; onCreated: (c: Category) => void; onMore?: () => void }) {
  const [busy, setBusy] = useState('')
  const [name, setName] = useState('')
  const create = async (n: string) => {
    const v = n.replace(/\s+/g, ' ').trim()
    if (v.length < 2 || busy) return
    setBusy(v)
    try { onCreated(await storeApi.createCategory(v)) }
    catch (e) { toast.error((e as Error).message) }
    finally { setBusy('') }
  }
  return (
    <div>
      <p style={muted}>{tx('Dans quelle catégorie rangez-vous ce produit ? Vos clients la verront dans le menu de la boutique.')}</p>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 10 }}>
        {profileOf(profile).categories.map((c) => (
          <button key={c} type="button" disabled={!!busy} onClick={() => create(tx(c))} style={{ ...chip(false), opacity: busy && busy !== tx(c) ? 0.5 : 1 }}>
            {busy === tx(c) ? <Loader2 size={13} className="animate-spin" /> : <Plus size={13} />} {tx(c)}
          </button>
        ))}
      </div>
      <form onSubmit={(e) => { e.preventDefault(); create(name) }} style={{ display: 'flex', gap: 8, marginTop: 12, flexWrap: 'wrap' }}>
        <input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} placeholder={tx('Autre catégorie…')} aria-label={tx('Nom de la catégorie')} style={{ ...input, flex: 1, minWidth: 180 }} />
        <button type="submit" disabled={!!busy || name.trim().length < 2} style={btn('primary', !!busy || name.trim().length < 2)}>{tx('Créer et ajouter un produit')}</button>
      </form>
      {onMore && <button type="button" onClick={onMore} style={{ ...btn('ghost'), marginTop: 10 }}>{tx('Organiser toutes mes catégories')}</button>}
    </div>
  )
}

function ProductRow({ p: raw, all, onEdit, onRemove }: { p: Product; /** the store's products: what a pack is made of */ all: Product[]; onEdit: () => void; onRemove: () => void }) {
  const p = raw.pack ? withPackView(all).find((x) => x.id === raw.id) ?? raw : raw
  const problems = p.pack ? p.pack.items.map((i) => packProblem(all.find((x) => x.id === i.product_id), i.allow)).filter(Boolean) : []
  const vs = p.store_variants ?? []
  const stock = vs.reduce((n, v) => n + (Number(v.stock) || 0), 0)
  // The price the store page shows (the lines' prices), not the editor's "Prix" field alone.
  const shown = priceView({ price: Number(p.price), variants: vs.map((v) => ({ price: Number(v.price) })) })
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: 10, borderRadius: 12, border: '1px solid var(--border)', background: 'var(--bg)' }}>
      {p.images?.[0] ? <img src={p.images[0]} alt="" style={{ width: 48, height: 48, borderRadius: 10, objectFit: 'contain', background: 'var(--bg)' }} />
        : <div style={{ width: 48, height: 48, borderRadius: 10, background: 'var(--border)', display: 'grid', placeItems: 'center', color: 'var(--text-muted)' }}><Package size={18} /></div>}
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--text)' }}>{p.name}</div>
        <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
          {p.pack ? <>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontWeight: 600, color: 'var(--brand)' }}><Layers size={12} /> {p.pack.items.length === 1 ? tx('Pack de 1 article') : tx('Pack de {0} articles', [p.pack.items.length])}</span> · {tx('{0} DH', [Number(p.price)])}
            {problems.length > 0 && <span style={{ color: 'var(--warning)' }}> · {problems.some((x) => x !== 'soldOut') ? tx('un article n’est plus disponible : modifiez le pack') : tx('épuisé : un article est en rupture de stock')}</span>}
          </> : <>
          {shown.from && <>{tx('À partir de')} </>}{tx('{0} DH · {1} variantes · stock {2}', [Math.round(shown.price * 100) / 100, vs.length, stock])}
          {vs.length === 0 && <span style={{ color: 'var(--warning)' }}> · {tx('aucune variante : pas encore commandable')}</span>}
          </>}
        </div>
      </div>
      <button type="button" onClick={onEdit} style={btn('ghost')} aria-label={tx('Modifier')}><Pencil size={14} /></button>
      <button type="button" style={btn('danger')} aria-label={tx('Retirer')} onClick={onRemove}><Trash2 size={14} /></button>
    </div>
  )
}

function Section({ title, hint, children }: { title: string; hint: string; children: React.ReactNode }) {
  return (
    <div style={card}>
      <h2 style={h2}>{title}</h2>
      <p style={{ ...muted, marginBottom: 14 }}>{hint}</p>
      {children}
    </div>
  )
}

function Toggle({ on, title, hint, onChange, preview }: { on: boolean; title: string; hint?: string; onChange: (v: boolean) => void; preview?: string }) {
  return (
    <button type="button" data-preview={preview} role="switch" aria-checked={on} onClick={() => onChange(!on)}
      style={{ ...choice(on), display: 'flex', alignItems: 'center', gap: 10, padding: 10 }}>
      <span style={{ width: 34, height: 20, borderRadius: 999, background: on ? 'var(--brand)' : 'var(--border)', position: 'relative', flexShrink: 0, transition: 'background .15s' }}>
        <span style={{ position: 'absolute', top: 2, insetInlineStart: on ? 16 : 2, width: 16, height: 16, borderRadius: 999, background: '#fff', transition: 'inset-inline-start .15s' }} />
      </span>
      <span>
        <span style={{ display: 'block', fontSize: 13, fontWeight: 600 }}>{title}</span>
        {hint && <span style={{ display: 'block', fontSize: 11.5, color: 'var(--text-muted)' }}>{hint}</span>}
      </span>
    </button>
  )
}

/**
 * Colour pairs the merchant picked that would be hard to read (lib/store-contrast.ts). Saving is never blocked:
 * the store already shows a readable colour in their place; « Corriger automatiquement » picks the closest
 * readable colours so the merchant sees (and keeps) what the buyers see.
 */
function ContrastWarnings({ colors, onFix }: { colors: Colors; onFix: () => void }) {
  const issues = contrastIssues(colors)
  if (!issues.length) return null
  return (
    <div role="status" style={{ marginTop: 12, padding: 12, borderRadius: 10, border: '1px solid var(--warning)', background: 'color-mix(in srgb, var(--warning) 10%, transparent)' }}>
      <ul style={{ margin: 0, paddingInlineStart: 18, display: 'grid', gap: 4 }}>
        {issues.map((i) => (
          <li key={i.id} style={{ fontSize: 13, color: 'var(--text)' }}>
            <strong>{tx(i.message)}</strong>{' '}
            <span style={{ color: 'var(--text-muted)', fontSize: 12 }}>{tx('Contraste : {0}:1 (minimum {1}:1)', [i.ratio, i.id === 'button' ? 3 : 4.5])}</span>
          </li>
        ))}
      </ul>
      <p style={{ ...muted, fontSize: 12, margin: '8px 0 10px' }}>{tx('Votre boutique reste lisible : une couleur plus contrastée est utilisée à l’affichage. Corrigez pour la choisir vous-même.')}</p>
      <button type="button" onClick={onFix} style={btn('ghost')}><Check size={14} /> {tx('Corriger automatiquement')}</button>
    </div>
  )
}

/** Boutique hero: its background image (upload, one of the product photos, or the default) and the layer over it. */
function HeroSettings({ hero, effectiveImage, photos, uploading, onUpload, onChange }: {
  hero: Hero; effectiveImage: string | null; photos: string[]; uploading: boolean; onUpload: () => void; onChange: (patch: Partial<Hero>) => void
}) {
  const thumb = (src: string, selected: boolean) => (
    // eslint-disable-next-line @next/next/no-img-element -- merchant's Supabase images, same as the rest of the wizard
    <img src={src} alt="" style={{ width: '100%', aspectRatio: '1 / 1', objectFit: 'cover', borderRadius: 8, display: 'block', outline: selected ? '2px solid var(--primary)' : '1px solid var(--border)', outlineOffset: selected ? 2 : 0 }} />
  )
  return (
    <div style={{ marginTop: 20 }}>
      <span style={label}>{tx('Bannière d’accueil')}</span>
      <p style={{ ...muted, fontSize: 12, margin: '0 0 10px' }}>{tx('L’image de fond de votre page d’accueil, avec un voile pour garder le titre lisible.')}</p>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
        {effectiveImage
          // eslint-disable-next-line @next/next/no-img-element
          ? <img src={effectiveImage} alt={tx('Image de la bannière')} style={{ width: 96, height: 54, objectFit: 'cover', borderRadius: 8, border: '1px solid var(--border)' }} />
          : <div style={{ width: 96, height: 54, borderRadius: 8, border: '1px dashed var(--border)' }} />}
        <button type="button" onClick={onUpload} disabled={uploading} style={btn('ghost', uploading)}>
          {uploading ? <Loader2 size={14} className="animate-spin" /> : <ImagePlus size={14} />} {tx('Importer une image')}
        </button>
        {hero.image_url && <button type="button" onClick={() => onChange({ image_url: null })} style={btn('ghost')}><RotateCcw size={14} /> {tx('Image par défaut')}</button>}
      </div>
      <p style={{ ...muted, fontSize: 11.5, margin: '6px 0 0' }}>
        {effectiveImage ? tx('Par défaut : la première photo de vos produits, sinon votre logo.') : tx('Aucune image : la bannière garde la couleur de votre thème.')}
      </p>
      {photos.length > 0 && (
        <>
          <span style={{ ...label, marginTop: 12, fontSize: 12 }}>{tx('Ou choisissez une photo de vos produits')}</span>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(56px, 1fr))', gap: 8 }}>
            {photos.map((u) => (
              <button key={u} type="button" onClick={() => onChange({ image_url: u })} aria-pressed={hero.image_url === u} aria-label={tx('Choisir cette photo')}
                style={{ padding: 0, border: 'none', background: 'none', cursor: 'pointer' }}>{thumb(u, hero.image_url === u)}</button>
            ))}
          </div>
        </>
      )}
      <span style={{ ...label, marginTop: 14 }}>{tx('Voile')}</span>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
        {(['dark', 'light'] as const).map((m) => (
          <button key={m} type="button" onClick={() => onChange({ mode: m })} aria-pressed={hero.mode === m} style={{ ...choice(hero.mode === m), padding: '8px 14px', display: 'inline-flex', alignItems: 'center', gap: 8 }}>
            <span aria-hidden style={{ width: 16, height: 16, borderRadius: 4, border: '1px solid var(--border)', background: m === 'dark' ? '#111111' : '#ffffff' }} />
            {m === 'dark' ? tx('Sombre') : tx('Clair')}
          </button>
        ))}
      </div>
      <label style={{ display: 'grid', gap: 6, marginTop: 12, fontSize: 13, color: 'var(--text)' }}>
        {tx('Opacité du voile : {0} %', [hero.opacity])}
        <input type="range" min={0} max={HERO_MAX_OPACITY} step={5} value={hero.opacity} onChange={(e) => onChange({ opacity: Number(e.target.value) })} />
      </label>
    </div>
  )
}

/** « Photos des produits »: the frame of product photos on the store (stores.image_display). Whole photo by default. */
function PhotoSettings({ value, theme, sample, onChange }: {
  value: ImageDisplay; theme: ThemeId; sample: string | null; onChange: (patch: Partial<ImageDisplay>) => void
}) {
  return (
    <div style={{ marginTop: 16 }}>
      <span style={label}>{tx('Photos des produits')}</span>
      <p style={{ ...muted, fontSize: 12, margin: '0 0 8px' }}>{tx('La forme des photos dans la boutique. Vos photos ne sont jamais coupées à l’envoi.')}</p>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: 10 }}>
        {IMAGE_SHAPE_CHOICES.map((c) => {
          const on = value.shape === c.id
          const frame = photoFrame({ shape: c.id, fill: value.fill }, theme, 'card')
          return (
            <button key={c.id} type="button" onClick={() => onChange({ shape: c.id })} aria-pressed={on} style={{ ...choice(on), padding: 10, display: 'flex', flexDirection: 'column', gap: 6 }}>
              <div style={{ height: 70, display: 'grid', placeItems: 'center' }}>
                {sample
                  // eslint-disable-next-line @next/next/no-img-element
                  ? <img src={sample} alt="" style={{ height: 70, width: frame.ratio ? 'auto' : undefined, maxWidth: '100%', aspectRatio: frame.ratio, objectFit: frame.fit, borderRadius: 6, background: 'var(--border)' }} />
                  : <div style={{ height: 60, aspectRatio: frame.ratio ?? '2 / 3', borderRadius: 6, background: 'var(--border)' }} />}
              </div>
              <div style={{ fontWeight: 700, fontSize: 13 }}>{tx(c.label)}</div>
              <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>{tx(c.hint)}</div>
            </button>
          )
        })}
      </div>
      {value.shape !== 'original' && (
        <label style={{ display: 'flex', alignItems: 'flex-start', gap: 8, marginTop: 10, fontSize: 13, cursor: 'pointer' }}>
          <input type="checkbox" checked={value.fill} onChange={(e) => onChange({ fill: e.target.checked })} style={{ marginTop: 2 }} />
          <span>{tx('Remplir le cadre')}<span style={{ ...muted, display: 'block', fontSize: 11.5 }}>{tx('La photo occupe tout le cadre, ses bords peuvent être coupés.')}</span></span>
        </label>
      )}
    </div>
  )
}
