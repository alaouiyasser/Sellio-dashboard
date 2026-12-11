// A product's description on the store. Rich (description_doc, Lot C): React elements only, never innerHTML; the doc
// is checked again here (normalizeDoc). No rich doc: the plain text exactly as before (pre-line).
import type { CSSProperties, ReactNode } from 'react'
import { normalizeDoc, type Run } from '@/lib/rich-description'

const runs = (c: Run[]): ReactNode[] => c.map((r, i) => (r.b ? <strong key={i}>{r.s}</strong> : <span key={i}>{r.s}</span>))

export default function RichDescription({ doc, text, style }: { doc: unknown; text: string | null | undefined; style?: CSSProperties }) {
  const d = normalizeDoc(doc)
  if (!d) {
    if (!text?.trim()) return null
    return <div style={{ lineHeight: 1.7, whiteSpace: 'pre-line', opacity: 0.92, ...style }}>{text}</div>
  }
  return (
    <div className="sf-rich" style={{ lineHeight: 1.7, opacity: 0.92, overflowWrap: 'anywhere', ...style }}>
      {d.blocks.map((b, i) => {
        if (b.t === 'p') return <p key={i} style={{ margin: '0 0 12px' }}>{runs(b.c)}</p>
        if (b.t === 'h') return <h3 key={i} style={{ fontSize: 17, fontWeight: 800, lineHeight: 1.3, margin: '18px 0 8px' }}>{runs(b.c)}</h3>
        if (b.t === 'ul' || b.t === 'ol') {
          const L = b.t
          return <L key={i} style={{ margin: '0 0 12px', paddingInlineStart: 22, listStyle: L === 'ul' ? 'disc' : 'decimal' }}>{b.items.map((it, j) => <li key={j} style={{ marginBottom: 4 }}>{runs(it)}</li>)}</L>
        }
        if (b.t !== 'img') return null
        return (
          // eslint-disable-next-line @next/next/no-img-element
          <img key={i} src={b.url} alt="" loading="lazy" decoding="async"
            style={{ display: 'block', width: '100%', height: 'auto', margin: '6px 0 14px', borderRadius: 8 }} />
        )
      })}
    </div>
  )
}
