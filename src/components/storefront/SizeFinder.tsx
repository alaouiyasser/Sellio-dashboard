'use client'
// « Trouver ma taille » (lib/size-guide.ts): the buyer types his height and weight (trousers: weight or waist, shoes: the
// length of his foot) and reads his size. What he types stays in this browser tab (sessionStorage), never sent: the other
// articles of a pack and the other products of the store then show his size without asking again.
import { useId, useSyncExternalStore } from 'react'
import { Check, Ruler, Sparkles } from 'lucide-react'
import {
  adviseSize, columnLabel, finderFields, isChildGuide, sameSize, sizeKey, sizeMeasures, sizeText, unitText, withoutUnit, type Advice, type BodyField, type BodyInput,
} from '@/lib/size-guide'
import type { PublicSizeGuide } from '@/lib/storefront'
import { btnStyle, type Look } from './kit'

const KEY = 'sellio-body', CHANGED = 'sellio-body-changed'
/** Where the storage is refused (some in-app browsers), the page itself remembers. */
let memory: string | null = null
const read = () => { if (memory === null) { try { memory = sessionStorage.getItem(KEY) ?? '' } catch { memory = '' } } return memory }
const subscribe = (cb: () => void) => { window.addEventListener(CHANGED, cb); return () => window.removeEventListener(CHANGED, cb) }

/** What the buyer typed. A child's measurements are kept apart from the buyer's own. */
export function useBody(child: boolean): [BodyInput, (patch: BodyInput) => void] {
  const raw = useSyncExternalStore(subscribe, read, () => '')
  let all: Record<string, BodyInput> = {}
  try { all = JSON.parse(raw || '{}') ?? {} } catch {}
  const who = child ? 'child' : 'self'
  const body = all[who] ?? {}
  return [body, (patch) => {
    memory = JSON.stringify({ ...all, [who]: { ...body, ...patch } })
    try { sessionStorage.setItem(KEY, memory) } catch {}
    window.dispatchEvent(new Event(CHANGED))
  }]
}

/** The product's own value for a size of the guide (« xl » → « XL »); undefined = the product does not sell it. */
export const optionValue = (sizes: string[], size: string) => sizes.find((x) => sameSize(x, size))

const QUESTION: Record<BodyField, string> = {
  height: 'Votre taille (cm)', weight: 'Votre poids (kg)', waist: 'Votre tour de taille (cm)', foot: 'Longueur de votre pied (cm)',
}
const EXAMPLE: Record<BodyField, [adult: string, child: string]> = { height: ['170', '110'], weight: ['65', '18'], waist: ['82', '55'], foot: ['25.5', '18'] }

export function SizeFinder({ l, guide, soldOut, sizes, onPick }: {
  l: Look; guide: PublicSizeGuide; soldOut: Set<string>; sizes: string[]; onPick: (size: string) => void
}) {
  const id = useId()
  const child = isChildGuide(guide)
  const [body, setBody] = useBody(child)
  const fields = finderFields(guide)
  if (!fields.length) return null
  const advice = adviseSize(guide, body)
  return (
    <div style={{ display: 'grid', gap: 14 }}>
      <div style={{ display: 'grid', gap: 12, gridTemplateColumns: `repeat(${fields.length}, minmax(0, 1fr))` }}>
        {fields.map((f) => {
          const optional = f === 'waist' && fields.length > 1 ? 'si vous le connaissez' : child && f === 'weight' ? 'facultatif' : null
          const question = child && f === 'height' ? 'Taille de l’enfant (cm)' : child && f === 'weight' ? 'Poids de l’enfant (kg)' : QUESTION[f]
          return (
            <div key={f} style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 6 }}>
              <label htmlFor={`${id}${f}`} style={{ fontWeight: 700, fontSize: 14, lineHeight: 1.35 }}>
                {l.tr(question)}{optional && <span style={{ display: 'block', fontWeight: 400, fontSize: 12.5, opacity: 0.7 }}>{l.tr(optional)}</span>}
              </label>
              <input id={`${id}${f}`} dir="ltr" inputMode="decimal" autoComplete="off" maxLength={7} value={body[f] ?? ''} placeholder={EXAMPLE[f][child ? 1 : 0]}
                onChange={(e) => setBody({ [f]: e.target.value })}
                style={{ font: 'inherit', fontSize: 20, fontWeight: 700, textAlign: 'center', width: '100%', boxSizing: 'border-box', padding: '12px 8px', borderRadius: Math.max(l.t.radius, 8), border: `1.5px solid ${l.s.text}40`, background: l.c.background, color: l.s.text }} />
            </div>
          )
        })}
      </div>
      {!guide.how_to_measure && fields.includes('foot') && <Tip l={l}>{l.tr('Posez le talon contre un mur et mesurez jusqu’au bout du plus long orteil.')}</Tip>}
      {!guide.how_to_measure && fields.includes('waist') && <Tip l={l}>{l.tr('Passez un mètre autour de la taille, là où vous portez le pantalon.')}</Tip>}
      <div aria-live="polite">
        <Result l={l} guide={guide} advice={advice} soldOut={soldOut} sizes={sizes} onPick={onPick} />
      </div>
    </div>
  )
}

const Tip = ({ l, children }: { l: Look; children: React.ReactNode }) => (
  <p style={{ margin: 0, display: 'flex', gap: 8, fontSize: 13, lineHeight: 1.5, color: l.s.text, opacity: 0.8 }}><Ruler size={15} aria-hidden style={{ flexShrink: 0, marginTop: 2 }} />{children}</p>
)

function Result({ l, guide, advice, soldOut, sizes, onPick }: { l: Look; guide: PublicSizeGuide; advice: Advice; soldOut: Set<string>; sizes: string[]; onPick: (size: string) => void }) {
  if (advice.state === 'empty') return null
  const box = { padding: 14, borderRadius: Math.max(l.t.radius, 10), background: l.c.secondary, color: l.s.textOnSecondary }
  if (advice.state !== 'ok') {
    const row = advice.state === 'big' ? guide.rows[guide.rows.length - 1] : guide.rows[0]
    return <div style={{ ...box, fontSize: 14, lineHeight: 1.5 }}>{l.tr(advice.state === 'big' ? 'Ces mesures dépassent la plus grande taille ({0}).' : 'Ces mesures sont en dessous de la plus petite taille ({0}).', [sizeText(row.size, l.lang)])}</div>
  }
  const value = optionValue(sizes, advice.size), out = soldOut.has(sizeKey(advice.size))
  return (
    <div style={{ ...box, display: 'grid', gap: 12 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
        <span style={{ fontWeight: 700, fontSize: 15 }}>{l.tr('Votre taille conseillée')}</span>
        <strong style={{ fontSize: 30, lineHeight: 1 }}><bdi>{sizeText(advice.size, l.lang)}</bdi></strong>
      </div>
      {advice.next && <div style={{ fontSize: 13.5 }}>{l.tr('Pour être plus à l’aise, prenez {0}.', [sizeText(advice.next, l.lang)])}</div>}
      {out ? <div style={{ fontSize: 13.5, fontWeight: 600 }}>{l.tr('Cette taille est épuisée pour le moment.')}</div>
        : value && <button type="button" data-sf-btn="" onClick={() => onPick(value)} style={btnStyle(l, { width: '100%' })}><Check size={18} aria-hidden /> {l.tr('Choisir {0}', [sizeText(value, l.lang)])}</button>}
    </div>
  )
}

/**
 * Right under the sizes: whom the chosen size fits (« 60-70 kg · 165-174 cm »), and, once the buyer used the finder on
 * this store, the size recommended for him, one tap away.
 */
export function SizeHint({ l, guide, sizes, chosen, soldOut, onPick }: {
  l: Look; guide: PublicSizeGuide; sizes: string[]; chosen?: string; soldOut: Set<string>; onPick: (size: string) => void
}) {
  const [body] = useBody(isChildGuide(guide))
  const advice = adviseSize(guide, body)
  const best = advice.state === 'ok' && !soldOut.has(sizeKey(advice.size)) ? optionValue(sizes, advice.size) : undefined
  const measures = sizeMeasures(guide, chosen)
  if (!measures.length && !best) return null
  // Whom the size fits needs no name (« 60-70 kg · 165-174 cm »); the other measurements keep theirs.
  const isBody = (m: (typeof measures)[number]) => m.kind === 'weight' || m.kind === 'height'
  const fits = measures.filter(isBody), others = measures.filter((m) => !isBody(m))
  const amount = (m: (typeof measures)[number]) => <><bdi dir={m.unit ? 'ltr' : undefined}>{m.value}</bdi>{m.unit && ` ${unitText(m.unit, l.lang)}`}</>
  return (
    <div role="status" style={{ display: 'grid', gap: 8, marginTop: 10, fontSize: 13.5, lineHeight: 1.5 }}>
      {measures.length > 0 && (
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: 6 }}>
          <Ruler size={15} aria-hidden style={{ flexShrink: 0, marginTop: 3, opacity: 0.6 }} />
          <span style={{ display: 'flex', flexWrap: 'wrap', columnGap: 14 }}>
            {fits.length > 0 && <span>{l.tr('Convient à : {0}', [''])}<strong>{fits.map((m, i) => <span key={m.column.key}>{i > 0 && ' · '}{amount(m)}</span>)}</strong></span>}
            {others.map((m) => <span key={m.column.key}><bdi>{withoutUnit(columnLabel(m.column, l.lang))}</bdi> : <strong>{amount(m)}</strong></span>)}
          </span>
        </div>
      )}
      {best && (chosen === best
        ? <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontWeight: 600, color: l.s.accent }}><Check size={15} aria-hidden /> {l.tr('Votre taille conseillée')}</span>
        : (
          <button type="button" onClick={() => onPick(best)} style={{ justifySelf: 'start', display: 'inline-flex', alignItems: 'center', gap: 6, font: 'inherit', fontWeight: 700, color: l.s.accent, background: 'none', border: `1.5px solid ${l.s.accentUi}`, borderRadius: 999, padding: '6px 12px', cursor: 'pointer' }}>
            <Sparkles size={15} aria-hidden /> {l.tr('Conseillée pour vous : {0}', [sizeText(best, l.lang)])}
          </button>
        ))}
    </div>
  )
}
