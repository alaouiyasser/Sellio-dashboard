'use client'
// The merchant's own texts of a product's landing page (lib/store-landing.ts): title, subtitle, arguments.
// His words are shown as written, in the direction of the language he wrote them in.
import { useEffect, useState, type ReactNode } from 'react'
import { CircleCheck } from 'lucide-react'
import { dirOf } from '@/lib/store-i18n'
import { LANDING_PREVIEW_MESSAGE, type landingFor } from '@/lib/store-landing'
import { Block, type Look } from './kit'
import { useStoreLang } from './lang'

export type LandingText = ReturnType<typeof landingFor>

/**
 * Top of the page: the product's photos, then what it is (small), the title, one or two sentences, and under them
 * (`children`) the rating, the price and the button to the order form.
 */
export function LandingPageHero({ l, text, productName, photos, children }: { l: Look; text: LandingText; productName: string; photos: ReactNode; children: ReactNode }) {
  const { t, theme } = l
  const rtl = text.lang === 'ar'
  return (
    <section id="produit" style={{ background: l.c.background, color: l.s.text, padding: '24px 0 32px' }}>
      <div className="sf-wrap sf-product" style={{ alignItems: 'center' }}>
        {photos}
        <div style={{ minWidth: 0 }}>
          <div dir={dirOf(text.lang)} lang={text.lang}>
            {text.title !== productName && <div style={{ fontSize: 14, fontWeight: 600, opacity: 0.75, marginBottom: 8 }}><bdi>{productName}</bdi></div>}
            <h1 style={{
              fontSize: `clamp(${Math.round(t.h1 * 0.62)}px, 4.6vw, ${Math.round(t.h1 * 0.9)}px)`, fontWeight: theme === 'elegance' ? 400 : 900, lineHeight: rtl ? 1.35 : 1.15, margin: '0 0 12px',
              fontStyle: theme === 'elegance' && !rtl ? 'italic' : 'normal', textTransform: theme === 'impact' ? 'uppercase' : 'none', overflowWrap: 'anywhere',
            }}>{text.title}</h1>
            {text.subtitle && <p style={{ fontSize: 16.5, lineHeight: 1.6, opacity: 0.9, margin: '0 0 16px', overflowWrap: 'anywhere' }}>{text.subtitle}</p>}
          </div>
          {children}
        </div>
      </div>
    </section>
  )
}

/** The owner looking at a page that is not published yet, on a store that is online. */
export function PageDraftBanner() {
  const { t } = useStoreLang()
  return (
    <div role="status" style={{ background: '#fef3c7', color: '#78350f', padding: '10px 16px', fontSize: 14, textAlign: 'center' }}>
      {t('Aperçu : seul vous voyez cette page tant qu’elle n’est pas publiée. Les commandes y sont désactivées.')}
    </div>
  )
}

/** The arguments: two columns on a computer, one on a phone. */
export function LandingBenefits({ l, text }: { l: Look; text: LandingText }) {
  if (!text.benefits.length) return null
  return (
    <Block l={l} id="arguments">
      <ul className="sf-args" dir={dirOf(text.lang)} lang={text.lang} style={{ listStyle: 'none', margin: 0, padding: 0 }}>
        {text.benefits.map((b, i) => (
          <li key={i} style={{ display: 'flex', gap: 12, alignItems: 'flex-start' }}>
            <CircleCheck size={22} style={{ flexShrink: 0, marginTop: 2, color: l.s.accentUi }} aria-hidden />
            <div style={{ minWidth: 0, overflowWrap: 'anywhere' }}>
              {b.title && <div style={{ fontWeight: 700, fontSize: 16.5, marginBottom: 3 }}>{b.title}</div>}
              {b.text && <div style={{ fontSize: 15, lineHeight: 1.6, opacity: 0.85 }}>{b.text}</div>}
            </div>
          </li>
        ))}
      </ul>
    </Block>
  )
}

/**
 * Owner's preview inside the editor (same origin, in its frame): the texts being typed, before they are saved.
 * Only on a preview page and only from the page that holds the frame; a buyer's page never listens.
 */
export function useLandingDraft(preview: boolean): unknown {
  const [draft, setDraft] = useState<unknown>(undefined)
  useEffect(() => {
    if (!preview || window.parent === window) return
    const onMessage = (e: MessageEvent) => {
      if (e.origin !== window.location.origin || e.source !== window.parent) return
      const d = e.data as { type?: unknown; landing?: unknown } | null
      if (d?.type === LANDING_PREVIEW_MESSAGE) setDraft(d.landing ?? undefined)
    }
    window.addEventListener('message', onMessage)
    window.parent.postMessage({ type: `${LANDING_PREVIEW_MESSAGE}-ready` }, window.location.origin)
    return () => window.removeEventListener('message', onMessage)
  }, [preview])
  return draft
}
