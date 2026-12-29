'use client'
// « Guide des tailles » link next to the size option of a product page. When the « Guide des tailles »
// section shows the table on the same page, the link scrolls to it; otherwise it opens the table in a
// modal (bottom sheet on a phone, centred box on a computer). Buyer-facing text in the buyer's language (l.tr).
import { useEffect, useId, useRef, useState, type CSSProperties, type MouseEvent } from 'react'
import { Ruler, X } from 'lucide-react'
import { Img, SizeGuideTable, type Look, type SizeGuideTableData } from './kit'

export function SizeGuideLink({ l, data, scrollTo, article, onPick }: {
  l: Look; data: SizeGuideTableData
  /** id of the section that shows the table on this page: the link scrolls there instead of opening the modal. */
  scrollTo?: string
  /** An article of a pack: the guide opens under its photo and name, and a tap on a row chooses that size. */
  article?: { name: string; image: string | null }
  onPick?: (size: string) => void
}) {
  const [open, setOpen] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null)
  const look: CSSProperties = {
    font: 'inherit', fontSize: 13, fontWeight: 600, color: 'inherit', background: 'none', border: 'none', padding: '4px 0', cursor: 'pointer',
    display: 'inline-flex', alignItems: 'center', gap: 6, textDecoration: 'underline', textUnderlineOffset: 3, whiteSpace: 'nowrap',
  }
  // Several guides on one page (a pack): a real button, easy to see and to tap.
  const pill: CSSProperties = { ...look, textDecoration: 'none', padding: '7px 12px', borderRadius: 999, border: `1.5px solid ${l.s.text}33` }
  const label = <><Ruler size={15} aria-hidden /> {l.tr('Guide des tailles')}</>

  if (scrollTo) {
    const go = (e: MouseEvent<HTMLAnchorElement>) => {
      const target = document.getElementById(scrollTo)
      if (!target) return // the browser follows the #anchor itself
      e.preventDefault()
      const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
      target.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' })
      // Keyboard and screen-reader users land on the section too (without a second jump).
      if (!target.hasAttribute('tabindex')) target.setAttribute('tabindex', '-1')
      target.focus({ preventScroll: true })
      history.replaceState(null, '', `#${scrollTo}`)
    }
    return <a href={`#${scrollTo}`} onClick={go} style={look}>{label}</a>
  }

  return (
    <>
      <button ref={trigger} type="button" onClick={() => setOpen(true)} aria-haspopup="dialog" aria-label={article ? `${l.tr('Guide des tailles')} : ${article.name}` : undefined} style={article ? pill : look}>{label}</button>
      {open && <SizeGuideModal l={l} data={data} article={article} onPick={onPick} onClose={() => { setOpen(false); trigger.current?.focus() }} />}
    </>
  )
}

function SizeGuideModal({ l, data, article, onPick, onClose }: {
  l: Look; data: SizeGuideTableData; article?: { name: string; image: string | null }; onPick?: (size: string) => void; onClose: () => void
}) {
  const { c } = l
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
      const f = box.current.querySelectorAll<HTMLElement>('button, [href], [tabindex]:not([tabindex="-1"])')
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
        .sf-sg-box { width: 100%; max-height: 88vh; border-radius: 16px 16px 0 0 }
        @media (min-width: 720px) {
          .sf-sg { align-items: center; padding: 24px }
          .sf-sg-box { width: min(680px, 100%); max-height: 85vh; border-radius: 16px }
        }
      `}</style>
      <div onClick={onClose} style={{ position: 'absolute', inset: 0, background: 'rgba(0,0,0,.45)' }} />
      <div ref={box} className="sf-sg-box" style={{
        position: 'relative', display: 'flex', flexDirection: 'column', background: c.background, color: l.s.text,
        boxShadow: '0 -10px 30px rgba(0,0,0,.2)', fontFamily: l.font, overflow: 'hidden',
      }}>
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12, padding: '18px 20px 12px', borderBottom: line }}>
          {article && <div style={{ width: 52, flexShrink: 0 }}><Img l={l} src={article.image} photo="thumb" /></div>}
          <div style={{ minWidth: 0, flex: 1 }}>
            <h2 id={titleId} style={{ margin: 0, fontSize: 19, fontWeight: 800, lineHeight: 1.25, overflowWrap: 'anywhere' }}>{article ? article.name : l.tr('Guide des tailles')}</h2>
            <div style={{ fontSize: 13, opacity: 0.7, marginTop: 4 }}>{l.tr('{0} · mesures en cm', [article ? l.tr('Guide des tailles') : data.guide.name])}</div>
          </div>
          <button ref={closeBtn} type="button" onClick={onClose} aria-label={l.tr('Fermer')}
            style={{ background: 'none', border: 'none', color: 'inherit', cursor: 'pointer', padding: 6, margin: -6, flexShrink: 0 }}><X size={22} /></button>
        </div>
        <div style={{ overflowY: 'auto', padding: '14px 20px 22px' }}>
          <SizeGuideTable l={l} data={data} onPick={onPick && ((size) => { onPick(size); onClose() })} />
        </div>
      </div>
    </div>
  )
}
