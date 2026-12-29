'use client'
// « Guides des tailles » tab: the guides of the whole store, one per kind of article (shoes, trousers, tops… and any
// category the merchant adds), set once. Then the guides made for one product only, from its own page.
import { useEffect, useState } from 'react'
import { Loader2, Pencil, Plus, Store } from 'lucide-react'
import { toast } from 'sonner'
import { storeApi, type Category, type Product, type SizeGuide } from '@/lib/store-api'
import { guideGroups, sizedProducts, sizeText, sortSizes, type GuideType, type GuideWho } from '@/lib/size-guide'
import { isSizeOption } from '@/lib/storefront'
import { tx, txLocale } from '@/lib/i18n'
import GuideIcon from './GuideIcon'
import SizeGuideEditor, { TYPES, guideName, scopeName } from './SizeGuideEditor'
import { withGuide } from './SizeGuideBanner'
import { btn, card, h2, label, muted } from './ui'

const usedBy = (n: number) => (n === 0 ? tx('Aucun produit') : n === 1 ? tx('1 produit') : tx('{0} produits', [n]))

export default function SizeGuidesPanel({ products, categories, onProducts }: { products: Product[]; categories: Category[]; onProducts: (change: (list: Product[]) => Product[]) => void }) {
  const [guides, setGuides] = useState<SizeGuide[] | null>(null)
  const [editor, setEditor] = useState<{ guide: SizeGuide | null; scope: 'store' | 'product'; start?: { type: GuideType; who: GuideWho } | null } | null>(null)
  useEffect(() => { storeApi.sizeGuides().then(setGuides).catch((e) => { toast.error((e as Error).message); setGuides([]) }) }, [])
  if (!guides) return <div style={{ ...card, display: 'grid', placeItems: 'center', minHeight: 160 }}><Loader2 size={20} className="animate-spin" style={{ color: 'var(--text-muted)' }} /></div>

  const ofStore = guides.filter((g) => g.applies_to), own = guides.filter((g) => !g.applies_to)
  const users = (g: SizeGuide) => products.filter((p) => p.size_guide_id === g.id)
  const todo = guideGroups(sizedProducts(products, isSizeOption, categories))
  const box: React.CSSProperties = { display: 'flex', alignItems: 'center', gap: 12, padding: 12, borderRadius: 12, border: '1px solid var(--border)', background: 'var(--card)', minWidth: 0 }
  const badge: React.CSSProperties = { width: 44, height: 44, flexShrink: 0, borderRadius: 12, display: 'grid', placeItems: 'center', color: 'var(--brand)', background: 'color-mix(in srgb, var(--brand) 9%, transparent)' }
  /** « S à XXL, 36 à 50 »: letters and numbers are two ranges. */
  const line = (g: SizeGuide) => {
    const s = sortSizes(g.rows.map((r) => r.size)), number = (x: string) => /^\d/.test(x)
    return [s.filter((x) => !number(x)), s.filter(number)].filter((l) => l.length).map((l) => l.map((x) => sizeText(x, txLocale()).replace(/^(سنت|شهر)ان$/, '$1ين'))).map((l) => (l.length > 1 ? tx('{0} à {1}', [l[0], l[l.length - 1]]) : l[0])).join(txLocale() === 'ar' ? '، ' : ', ')
  }
  const editing = editor?.guide ? users(editor.guide)[0] : undefined
  const option = editing?.option_defs?.find((o) => isSizeOption(o.name))
  return (
    <div style={{ ...card, display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
        <div style={{ flex: '1 1 260px' }}>
          <h2 style={h2}>{tx('Guides des tailles')}</h2>
          <p style={muted}>{tx('Un guide par type d’article, réglé une seule fois pour toute la boutique. Chaque produit prend le guide de son type ; vous pouvez donner un guide propre à un produit depuis sa fiche.')}</p>
        </div>
        <button type="button" onClick={() => setEditor({ guide: null, scope: 'store', start: null })} style={btn('primary')}><Plus size={14} /> {tx('Ajouter un guide')}</button>
      </div>

      {ofStore.length > 0 && (
        <div style={{ display: 'grid', gap: 8, gridTemplateColumns: 'repeat(auto-fill, minmax(min(250px, 100%), 1fr))' }}>
          {ofStore.map((g) => (
            <button key={g.id} type="button" onClick={() => setEditor({ guide: g, scope: 'store' })} aria-label={tx('Modifier « {0} »', [guideName(g.name)])} style={{ ...box, textAlign: 'start', cursor: 'pointer', color: 'var(--text)', font: 'inherit' }}>
              <span style={badge}><GuideIcon type={g.applies_to!.type} /></span>
              <span style={{ flex: 1, minWidth: 0 }}>
                <strong style={{ display: 'block', fontSize: 14, overflowWrap: 'anywhere' }}>{guideName(g.name)}</strong>
                <span style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>{usedBy(users(g).length)} · {line(g)}</span>
              </span>
              <Pencil size={15} style={{ color: 'var(--text-muted)', flexShrink: 0 }} aria-hidden />
            </button>
          ))}
        </div>
      )}

      {todo.length > 0 && (
        <div>
          <span style={label}>{ofStore.length ? tx('À créer pour vos autres produits') : tx('À créer pour vos produits')}</span>
          <div style={{ display: 'grid', gap: 8, gridTemplateColumns: 'repeat(auto-fill, minmax(min(250px, 100%), 1fr))' }}>
            {todo.map((t, i) => (
              <div key={i} style={{ ...box, borderStyle: 'dashed', background: 'transparent' }}>
                <span style={badge}><GuideIcon type={t.type} /></span>
                <span style={{ flex: 1, minWidth: 0 }}>
                  <strong style={{ display: 'block', fontSize: 14, color: 'var(--text)' }}>{tx(TYPES.find((x) => x.id === t.type)!.name)}{scopeName(t) !== scopeName({ ...t, who: 'mixte' }) && ` · ${tx(t.who === 'homme' ? 'Homme' : 'Femme')}`}</strong>
                  <span style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>{usedBy(t.items.length)}</span>
                </span>
                <button type="button" onClick={() => setEditor({ guide: null, scope: 'store', start: { type: t.type, who: t.who } })} style={{ ...btn('primary'), padding: '8px 12px' }}>{tx('Créer')}</button>
              </div>
            ))}
          </div>
        </div>
      )}

      {!ofStore.length && !todo.length && <p style={muted}>{tx('Ajoutez un guide pour chaque type d’article que vous vendez : chaussures, pantalons, chemises, ou toute autre catégorie.')}</p>}

      {own.length > 0 && (
        <div>
          <span style={label}>{tx('Guides propres à un produit')}</span>
          <div style={{ display: 'grid', gap: 6 }}>
            {own.map((g) => (
              <div key={g.id} style={{ ...box, flexWrap: 'wrap' }}>
                <span style={{ flex: '1 1 180px', minWidth: 0 }}>
                  <strong style={{ display: 'block', fontSize: 14, color: 'var(--text)', overflowWrap: 'anywhere' }}>{guideName(g.name)}</strong>
                  <span style={{ fontSize: 12.5, color: 'var(--text-muted)', overflowWrap: 'anywhere' }}>{users(g).map((p) => p.name).join(', ') || tx('Aucun produit')}</span>
                </span>
                <span style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <button type="button" onClick={() => setEditor({ guide: g, scope: 'store' })} style={{ ...btn('ghost'), padding: '8px 12px' }}><Store size={14} /> {tx('Utiliser pour toute la boutique')}</button>
                  <button type="button" onClick={() => setEditor({ guide: g, scope: 'product' })} style={{ ...btn('ghost'), padding: '8px 12px' }}><Pencil size={14} /> {tx('Modifier')}</button>
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {editor && (
        <SizeGuideEditor {...editor} products={products} categories={categories} onClose={() => setEditor(null)}
          product={editor.scope === 'product' && editor.guide ? { id: editing?.id ?? null, name: editing?.name ?? guideName(editor.guide.name), sizeLabel: option?.name ?? tx('Taille'), sizes: option?.values ?? [] } : null}
          onSaved={(g, attached, detached) => {
            setGuides((list) => (list!.some((x) => x.id === g.id) ? list!.map((x) => (x.id === g.id ? g : x)) : [...list!, g]))
            onProducts((list) => withGuide(list, g.id, attached, detached)); setEditor(null)
          }}
          onDeleted={(id) => {
            setGuides((list) => list!.filter((x) => x.id !== id))
            onProducts((list) => list.map((x) => (x.size_guide_id === id ? { ...x, size_guide_id: null } : x))); setEditor(null)
          }} />
      )}
    </div>
  )
}
