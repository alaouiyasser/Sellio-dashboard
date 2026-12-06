'use client'
// « Guide des tailles » of a product page: the merchant's table (sizes × measurements in cm) in a
// modal. Bottom sheet on a phone, centred box on a computer. The row of the size the buyer picked is
// highlighted. Buyer-facing text is French, like the rest of the storefront.
import { useEffect, useId, useRef, useState } from 'react'
import { Ruler, X } from 'lucide-react'
import { readable } from '@/lib/store-theme'
import { sizeGuideRowIndex, type PublicSizeGuide } from '@/lib/storefront'
import type { Look } from './kit'

/** The link next to the size option + its modal. */
export function SizeGuideLink({ l, guide, sizeLabel, chosen }: { l: Look; guide: PublicSizeGuide; sizeLabel: string; chosen?: string }) {
  const [open, setOpen] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null)
  return (
    <>
      <button ref={trigger} type="button" onClick={() => setOpen(true)} aria-haspopup="dialog"
        style={{
          font: 'inherit', fontSize: 13, fontWeight: 600, color: l.c.text, background: 'none', border: 'none', padding: '4px 0', cursor: 'pointer',
          display: 'inline-flex', alignItems: 'center', gap: 6, textDecoration: 'underline', textUnderlineOffset: 3, whiteSpace: 'nowrap',
        }}>
        <Ruler size={15} aria-hidden /> Guide des tailles
      </button>
      {open && <SizeGuideModal l={l} guide={guide} sizeLabel={sizeLabel} chosen={chosen} onClose={() => { setOpen(false); trigger.current?.focus() }} />}
    </>
  )
}

function SizeGuideModal({ l, guide, sizeLabel, chosen, onClose }: { l: Look; guide: PublicSizeGuide; sizeLabel: string; chosen?: string; onClose: () => void }) {
  const { c } = l
  const titleId = useId()
  const box = useRef<HTMLDivElement>(null)
  const closeBtn = useRef<HTMLButtonElement>(null)
  const close = useRef(onClose)
  useEffect(() => { close.current = onClose })
  const current = sizeGuideRowIndex(guide, chosen)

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

  const line = `1px solid ${c.text}1f`
  const cell: React.CSSProperties = { padding: '10px 12px', borderBottom: line, textAlign: 'center', whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }
  const sticky: React.CSSProperties = { position: 'sticky', left: 0, zIndex: 1, textAlign: 'left', fontWeight: 700 }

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
        position: 'relative', display: 'flex', flexDirection: 'column', background: c.background, color: c.text,
        boxShadow: '0 -10px 30px rgba(0,0,0,.2)', fontFamily: l.font, overflow: 'hidden',
      }}>
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12, padding: '18px 20px 12px', borderBottom: line }}>
          <div style={{ minWidth: 0 }}>
            <h2 id={titleId} style={{ margin: 0, fontSize: 19, fontWeight: 800, lineHeight: 1.25 }}>Guide des tailles</h2>
            <div style={{ fontSize: 13, opacity: 0.7, marginTop: 4 }}>{guide.name} · mesures en cm</div>
          </div>
          <button ref={closeBtn} type="button" onClick={onClose} aria-label="Fermer"
            style={{ background: 'none', border: 'none', color: 'inherit', cursor: 'pointer', padding: 6, margin: -6, flexShrink: 0 }}><X size={22} /></button>
        </div>

        <div style={{ overflowY: 'auto', padding: '14px 20px 22px' }}>
          {current >= 0 && <p style={{ margin: '0 0 10px', fontSize: 13, opacity: 0.8 }}>La ligne surlignée correspond à la taille choisie ({guide.rows[current].size}).</p>}
          <div tabIndex={0} role="region" aria-label="Tableau des tailles, défilement horizontal" style={{ overflowX: 'auto', border: line, borderRadius: Math.max(l.t.radius, 6) }}>
            <table style={{ borderCollapse: 'separate', borderSpacing: 0, width: '100%', fontSize: 14 }}>
              <thead>
                <tr>
                  <th scope="col" style={{ ...cell, ...sticky, background: c.secondary }}>{sizeLabel}</th>
                  {guide.columns.map((col) => <th key={col.key} scope="col" style={{ ...cell, background: c.secondary, fontWeight: 700 }}>{col.label}</th>)}
                </tr>
              </thead>
              <tbody>
                {guide.rows.map((r, i) => {
                  const on = i === current
                  const bg = on ? c.primary : c.background
                  const fg = on ? readable(c.primary) : c.text
                  return (
                    <tr key={r.size} aria-current={on ? 'true' : undefined} style={{ background: bg, color: fg, fontWeight: on ? 700 : 400 }}>
                      <th scope="row" style={{ ...cell, ...sticky, background: bg, color: fg }}>{r.size}</th>
                      {guide.columns.map((col) => <td key={col.key} style={cell}>{r.values?.[col.key] ?? '–'}</td>)}
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>

          {(guide.how_to_measure || guide.image_url) && (
            <div style={{ marginTop: 18 }}>
              <h3 style={{ margin: '0 0 8px', fontSize: 15, fontWeight: 700 }}>Comment mesurer</h3>
              {guide.how_to_measure && <p style={{ margin: 0, lineHeight: 1.6, whiteSpace: 'pre-line', fontSize: 14, opacity: 0.9 }}>{guide.how_to_measure}</p>}
              {guide.image_url && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={guide.image_url} alt="Comment prendre les mesures" loading="lazy"
                  style={{ display: 'block', width: '100%', maxWidth: 420, height: 'auto', marginTop: 12, borderRadius: l.t.imgRadius, background: c.secondary }} />
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
