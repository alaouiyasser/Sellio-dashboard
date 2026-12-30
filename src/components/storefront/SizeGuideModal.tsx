'use client'
// Size button beside the sizes (product page, each article of a pack): « Trouver ma taille » when the guide can answer from
// the buyer's own measurements (SizeFinder), else « Guide des tailles ». It opens a modal (bottom sheet on a phone, centred
// box on a computer) with the finder first and the full table under it. Buyer-facing text in the buyer's language (l.tr).
import { useEffect, useId, useRef, useState } from 'react'
import { ChevronDown, Ruler, X } from 'lucide-react'
import { finderFields, kindOf } from '@/lib/size-guide'
import { waLink } from '@/lib/storefront'
import { Img, SizeGuideTable, type Look, type SizeGuideTableData } from './kit'
import { SizeFinder } from './SizeFinder'

interface Props {
  l: Look; data: SizeGuideTableData
  /** The guide opens under the photo and the name of its article: a pack has several. */
  article: { name: string; image: string | null }
  /** Sizes of the article, as the merchant wrote them. */
  sizes: string[]
  onPick: (size: string) => void
}

export function SizeGuideLink(props: Props) {
  const { l, data, article } = props
  const [open, setOpen] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null)
  const label = l.tr(finderFields(data.guide).length ? 'Trouver ma taille' : 'Guide des tailles')
  return (
    <>
      <button ref={trigger} type="button" onClick={() => setOpen(true)} aria-haspopup="dialog" aria-label={`${label} : ${article.name}`} style={{
        font: 'inherit', fontSize: 13, fontWeight: 600, color: 'inherit', background: 'none', cursor: 'pointer', whiteSpace: 'nowrap',
        display: 'inline-flex', alignItems: 'center', gap: 6, padding: '7px 12px', borderRadius: 999, border: `1.5px solid ${l.s.text}33`,
      }}><Ruler size={15} aria-hidden /> {label}</button>
      {open && <SizeGuideModal {...props} onClose={() => { setOpen(false); trigger.current?.focus() }} />}
    </>
  )
}

function SizeGuideModal({ l, data, article, sizes, onPick, onClose }: Props & { onClose: () => void }) {
  const { c } = l
  const finder = finderFields(data.guide).length > 0
  // Guides made of weights say their unit in each column.
  const allCm = data.guide.columns.every((x) => kindOf(x) !== 'weight')
  const wa = waLink(l.store.whatsapp, l.tr('Bonjour, j’ai une question sur les tailles : ') + article.name)
  const pick = (size: string) => { onPick(size); onClose() }
  const titleId = useId()
  const box = useRef<HTMLDivElement>(null)
  const closeBtn = useRef<HTMLButtonElement>(null)
  const close = useRef(onClose)
  useEffect(() => { close.current = onClose })

  useEffect(() => {
    closeBtn.current?.focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.preventDefault(); close.current(); return }
      if (e.key !== 'Tab' || !box.current) return
      // Keep the focus inside the modal.
      const f = box.current.querySelectorAll<HTMLElement>('button, input, summary, [href], [tabindex]:not([tabindex="-1"])')
      if (!f.length) return
      const first = f[0], last = f[f.length - 1]
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus() }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus() }
    }
    window.addEventListener('keydown', onKey)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { window.removeEventListener('keydown', onKey); document.body.style.overflow = prev }
  }, [])

  const line = `1px solid ${l.s.text}1f`
  return (
    <div role="dialog" aria-modal="true" aria-labelledby={titleId} className="sf-sg" style={{ position: 'fixed', inset: 0, zIndex: 60 }}>
      <style>{`
        .sf-sg { display: flex; align-items: flex-end; justify-content: center }
        .sf-sg-box { width: 100%; max-height: 88vh; max-height: 88dvh; border-radius: 16px 16px 0 0 }
        .sf-sg-all > summary { list-style: none; cursor: pointer; display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 12px 0; font-weight: 600; font-size: 14px }
        .sf-sg-all > summary::-webkit-details-marker { display: none }
        .sf-sg-all[open] > summary svg { transform: rotate(180deg) }
        @media (min-width: 720px) {
          .sf-sg { align-items: center; padding: 24px }
          .sf-sg-box { width: min(560px, 100%); max-height: 85vh; border-radius: 16px }
        }
      `}</style>
      <div onClick={onClose} style={{ position: 'absolute', inset: 0, background: 'rgba(0,0,0,.45)' }} />
      <div ref={box} className="sf-sg-box" style={{
        position: 'relative', display: 'flex', flexDirection: 'column', background: c.background, color: l.s.text,
        boxShadow: '0 -10px 30px rgba(0,0,0,.2)', fontFamily: l.font, overflow: 'hidden',
      }}>
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12, padding: '18px 20px 12px', borderBottom: line }}>
          {article.image && <div style={{ width: 52, flexShrink: 0 }}><Img l={l} src={article.image} photo="thumb" /></div>}
          <div style={{ minWidth: 0, flex: 1 }}>
            <h2 id={titleId} style={{ margin: 0, fontSize: 19, fontWeight: 800, lineHeight: 1.25, overflowWrap: 'anywhere' }}>{l.tr(finder ? 'Trouver ma taille' : 'Guide des tailles')}</h2>
            <div style={{ fontSize: 13, opacity: 0.7, marginTop: 4 }}>{allCm && !finder ? l.tr('{0} · mesures en cm', [article.name]) : article.name}</div>
          </div>
          <button ref={closeBtn} type="button" onClick={onClose} aria-label={l.tr('Fermer')}
            style={{ background: 'none', border: 'none', color: 'inherit', cursor: 'pointer', padding: 6, margin: -6, flexShrink: 0 }}><X size={22} /></button>
        </div>
        <div style={{ overflowY: 'auto', padding: '14px 20px 22px' }}>
          {finder ? (
            <>
              <SizeFinder l={l} guide={data.guide} sizes={sizes} soldOut={data.soldOut} onPick={pick} />
              <details className="sf-sg-all" style={{ marginTop: 16, borderTop: line }}>
                <summary>{l.tr('Voir toutes les tailles')} <ChevronDown size={18} aria-hidden /></summary>
                <SizeGuideTable l={l} data={data} onPick={pick} />
              </details>
            </>
          ) : <SizeGuideTable l={l} data={data} onPick={pick} />}
          {wa && <p style={{ margin: '14px 0 0', fontSize: 13.5 }}>{l.tr('Un doute entre deux tailles ?')} <a href={wa} target="_blank" rel="noopener noreferrer" style={{ color: l.s.accent, fontWeight: 700 }}>{l.tr('Écrivez-nous sur WhatsApp.')}</a></p>}
        </div>
      </div>
    </div>
  )
}
