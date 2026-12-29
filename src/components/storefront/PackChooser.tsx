'use client'
// The articles of a pack on its page (lib/store-packs.ts): one card per piece, with its own photo, options, size guide
// and a tick once it is chosen. Colours are pre-selected, sizes never are.
import { Check, ChevronDown, Layers, Ruler } from 'lucide-react'
import { SIZE_GUIDE_SECTION_ID } from '@/lib/store-blocks'
import { colorOptionOf, galleryFor, isColorOption, swatchColors } from '@/lib/store-colors'
import { sizeGuideOf, soldOutSizes, valueAvailable } from '@/lib/storefront'
import { articleOptions, type PackArticle, type PackPicks, type PublicPack, type packChoice } from '@/lib/store-packs'
import { Block, Img, SizeGuideTable, type Look, type SizeGuideTableData } from './kit'
import Swatch from './Swatch'
import { SizeGuideLink } from './SizeGuideModal'
import ZoomButton, { type ZoomStart } from './ZoomButton'

export const packArticleId = (key: string) => `pack-${key}`
type Choice = ReturnType<typeof packChoice>

const guideData = (a: PackArticle, picks: PackPicks): SizeGuideTableData | null => {
  const g = sizeGuideOf(a)
  return g && { guide: g.guide, sizeLabel: g.option.name, chosen: picks[a.key]?.[g.option.name], soldOut: soldOutSizes(a, g.option) }
}

/** Photos of an article for the colour chosen (same rule as a product page). */
const articlePhotos = (a: PackArticle, picks: PackPicks, variantImage?: string | null) => {
  const color = colorOptionOf(a.option_defs)
  return galleryFor(a.images, color, color ? picks[a.key]?.[color.name] : null, variantImage)
}

export default function PackChooser({ l, pack, choice, picks, asked, onPick, onZoom }: {
  l: Look; pack: PublicPack; choice: Choice; picks: PackPicks
  /** The buyer tried to order: the articles still to choose are outlined. */
  asked: boolean
  onPick: (key: string, option: string, value: string) => void
  onZoom: (photos: string[], start: ZoomStart) => void
}) {
  const done = choice.articles.filter((x) => x.state === 'ready').length
  const total = choice.articles.length
  return (
    <section aria-label={l.tr('Contenu du pack')} style={{ display: 'grid', gap: 12 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
        <strong style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 16 }}><Layers size={18} style={{ color: l.s.accent }} aria-hidden /> {l.tn('Ce pack contient {0} articles', total)}</strong>
        {pack.available && <span aria-live="polite" style={{ fontSize: 13, fontWeight: 600, opacity: 0.75 }}>{l.tr('{0} sur {1} choisis', [done, total])}</span>}
      </div>
      <ol style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 10 }}>
        {choice.articles.map(({ article: a, name, variant, missing, state }) => {
          const photos = articlePhotos(a, picks, variant?.imageUrl)
          const ready = state === 'ready'
          const flagged = asked && !ready
          const guide = guideData(a, picks)
          return (
            <li key={a.key} id={packArticleId(a.key)} style={{
              padding: 12, borderRadius: Math.max(l.t.radius, 8), scrollMarginTop: 90, background: l.c.background,
              border: `1.5px solid ${flagged ? '#dc2626' : ready ? l.s.accentUi : `${l.s.text}22`}`, transition: 'border-color .2s ease',
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <div style={{ width: 72, flexShrink: 0 }}>
                  {photos[0]
                    ? <ZoomButton label={l.tr('Agrandir la photo : {0}', [name])} radius={l.t.imgRadius} onOpen={(start) => onZoom(photos, start)}><Img l={l} src={photos[0]} photo="thumb" alt={name} /></ZoomButton>
                    : <Img l={l} src={null} photo="thumb" />}
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontWeight: 700, lineHeight: 1.3, overflowWrap: 'anywhere' }}>{name}</div>
                  {a.label && a.label.trim() !== a.name && <div style={{ fontSize: 13, opacity: 0.7, overflowWrap: 'anywhere' }}>{a.name}</div>}
                  <div style={{ fontSize: 13, marginTop: 2, opacity: 0.75 }}>{l.tr('Vendu seul : {0}', [l.money(variant?.price ?? (a.variants.length ? Math.min(...a.variants.map((v) => v.price)) : a.price))])}</div>
                </div>
                <span aria-hidden style={{
                  width: 26, height: 26, flexShrink: 0, borderRadius: 999, display: 'grid', placeItems: 'center',
                  background: ready ? l.s.fill : 'transparent', color: ready ? l.s.onFill : 'inherit', border: ready ? 'none' : `1.5px dashed ${l.s.text}44`,
                }}>{ready && <Check size={16} strokeWidth={2.5} />}</span>
              </div>
              {articleOptions(a).map((d) => {
                const color = isColorOption(d.name), chosen = picks[a.key]?.[d.name]
                return (
                  <fieldset key={d.name} style={{ border: 'none', padding: 0, margin: '12px 0 0' }}>
                    <legend style={{ fontWeight: 700, fontSize: 14, marginBottom: 8, padding: 0, width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
                      <span>{d.name}{chosen ? ` : ${chosen}` : ''}</span>
                      {guide && guide.sizeLabel === d.name && <SizeGuideLink l={l} data={guide} />}
                    </legend>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                      {d.values.map((v) => {
                        const sel = chosen === v
                        const avail = valueAvailable(a, picks[a.key] ?? {}, d.name, v)
                        return (
                          <button key={v} type="button" aria-pressed={sel} title={avail ? v : l.tr('{0} (épuisé)', [v])} onClick={() => onPick(a.key, d.name, v)} style={{
                            font: 'inherit', fontSize: 14, cursor: 'pointer', minWidth: 44, minHeight: 40, justifyContent: 'center', paddingBlock: 6, paddingInlineStart: color ? 6 : 12, paddingInlineEnd: 12,
                            display: 'inline-flex', alignItems: 'center', gap: 8, borderRadius: l.theme === 'elegance' ? 0 : Math.max(l.t.radius, 6),
                            background: sel ? l.s.fill : 'transparent', color: sel ? l.s.onFill : 'inherit', border: `1.5px solid ${sel ? l.s.fill : `${l.s.text}33`}`,
                            opacity: avail ? 1 : 0.45, textDecoration: avail ? 'none' : 'line-through',
                          }}>
                            {color && <Swatch colors={swatchColors(d, v)} size={22} bg={sel ? l.s.fill : l.c.background} />}{v}
                          </button>
                        )
                      })}
                    </div>
                  </fieldset>
                )
              })}
              {(flagged || state === 'soldOut' || state === 'unavailable') && (
                <div role="status" style={{ marginTop: 10, fontSize: 13.5, fontWeight: 600, color: '#dc2626' }}>
                  {state === 'missing' ? l.tr('Choisissez : {0}', [missing.join(', ').toLowerCase()]) : state === 'soldOut' ? l.tr('En rupture de stock') : l.tr('Cette combinaison n’est pas disponible.')}
                </div>
              )}
            </li>
          )
        })}
      </ol>
    </section>
  )
}

/** « Guide des tailles » section of a pack: the guide of each article that has one, its chosen size highlighted. */
export function PackSizeGuides({ l, choice, picks }: { l: Look; choice: Choice; picks: PackPicks }) {
  const guides = choice.articles.flatMap(({ article, name }) => { const data = guideData(article, picks); return data ? [{ key: article.key, name, data }] : [] })
  if (!guides.length) return null
  return (
    <Block l={l} id={SIZE_GUIDE_SECTION_ID} style={{ scrollMarginTop: 72 }} narrow title={<span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}><Ruler size={20} />{l.tr('Guide des tailles')}</span>}>
      <div style={{ display: 'grid', gap: 10 }}>
        {guides.map((g, i) => (
          <details key={g.key} open={i === 0} className="sf-pack-guide" style={{ border: `1px solid ${l.s.text}1f`, borderRadius: Math.max(l.t.radius, 8), overflow: 'hidden' }}>
            <summary style={{ cursor: 'pointer', listStyle: 'none', padding: '14px 16px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
              <span><strong>{g.name}</strong> <span style={{ fontSize: 13, opacity: 0.7 }}>{l.tr('{0} · mesures en cm', [g.data.guide.name])}</span></span>
              <ChevronDown size={18} aria-hidden />
            </summary>
            <div style={{ padding: '0 16px 16px' }}><SizeGuideTable l={l} data={g.data} /></div>
          </details>
        ))}
      </div>
    </Block>
  )
}
