'use client'
// The guide of one product (product editor, article of a pack), like its delivery: the store's guide for this kind of
// article, a guide of its own, or none. The store's one is set once (SizeGuidesPanel); « Personnaliser » copies it.
import { useState } from 'react'
import { Pencil, Plus, TriangleAlert } from 'lucide-react'
import type { Category, Product, SizeGuide } from '@/lib/store-api'
import { matchGuide, sameSize, sizeList, type SizedArticle } from '@/lib/size-guide'
import { tx, txLocale } from '@/lib/i18n'
import SizeGuideEditor, { guideName } from './SizeGuideEditor'
import { btn, input, muted } from './ui'

export default function SizeGuideField({ product, value, onChange, guides, onGuides, products, categories, onProduct }: {
  product: SizedArticle & { id: string | null }
  /** Guide of the product, '' = none. */
  value: string; onChange: (id: string) => void
  guides: SizeGuide[]; onGuides: (list: SizeGuide[]) => void
  products: Product[]; categories: Category[]; onProduct: (p: Product) => void
}) {
  const [editor, setEditor] = useState<{ guide: SizeGuide | null; scope: 'store' | 'product'; base?: SizeGuide | null } | null>(null)
  const current = guides.find((g) => g.id === value) ?? null
  const match = matchGuide(product, guides)
  const ofStore = guides.filter((g) => g.applies_to), own = current && !current.applies_to ? current : null
  const missing = current ? product.sizes.filter((x) => !current.rows.some((r) => sameSize(r.size, x))) : []
  const small = { ...btn('ghost'), padding: '9px 12px' }
  return (
    <>
      <select value={current ? value : ''} onChange={(e) => onChange(e.target.value)} aria-label={tx('Guide des tailles')} style={{ ...input, background: 'var(--card)' }}>
        {ofStore.length > 0 && <optgroup label={tx('Guides de la boutique')}>{ofStore.map((g) => <option key={g.id} value={g.id}>{guideName(g.name)}{g.id === match?.id ? ` (${tx('conseillé')})` : ''}</option>)}</optgroup>}
        {own && <optgroup label={tx('Propre à ce produit')}><option value={own.id}>{guideName(own.name)}</option></optgroup>}
        <option value="">{tx('Aucun guide')}</option>
      </select>
      <p style={{ ...muted, fontSize: 12, margin: '6px 0 8px' }}>
        {own ? tx('Ce produit a son propre guide : celui de la boutique ne s’applique pas.')
          : current ? tx('Guide de la boutique, le même pour tous les produits de ce type.')
            : match ? tx('Votre boutique a un guide pour ce type d’article : « {0} ».', [guideName(match.name)])
              : tx('Aucun guide de la boutique ne correspond à ce produit.')}
      </p>
      {missing.length > 0 && (
        <p role="status" style={{ ...muted, fontSize: 12.5, marginBottom: 8, color: 'var(--warning)', display: 'flex', gap: 6 }}>
          <TriangleAlert size={14} style={{ flexShrink: 0, marginTop: 2 }} aria-hidden /> {tx('Tailles absentes du guide : {0}. Modifiez-le pour les ajouter.', [sizeList(missing, txLocale())])}
        </p>
      )}
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        {!current && (match
          ? <button type="button" onClick={() => onChange(match.id)} style={{ ...btn('primary'), padding: '9px 12px' }}>{tx('Utiliser « {0} »', [guideName(match.name)])}</button>
          : <button type="button" onClick={() => setEditor({ guide: null, scope: 'store' })} style={{ ...btn('primary'), padding: '9px 12px' }}><Plus size={14} /> {tx('Créer le guide de la boutique')}</button>)}
        {current && <button type="button" onClick={() => setEditor({ guide: current, scope: own ? 'product' : 'store' })} style={small}><Pencil size={14} /> {own ? tx('Modifier') : tx('Modifier pour toute la boutique')}</button>}
        {!own && <button type="button" onClick={() => setEditor({ guide: null, scope: 'product', base: current })} style={small}><Plus size={14} /> {tx('Guide propre à ce produit')}</button>}
      </div>
      {editor && (
        <SizeGuideEditor {...editor} product={product} products={products} categories={categories} onClose={() => setEditor(null)}
          onSaved={(g, attached, detached) => {
            onGuides(guides.some((x) => x.id === g.id) ? guides.map((x) => (x.id === g.id ? g : x)) : [...guides, g])
            for (const x of products) if (attached.includes(x.id) || detached.includes(x.id)) onProduct({ ...x, size_guide_id: attached.includes(x.id) ? g.id : null })
            if (product.id === null || attached.includes(product.id)) onChange(g.id)
            else if (detached.includes(product.id)) onChange('')
            setEditor(null)
          }}
          onDeleted={(id) => {
            onGuides(guides.filter((x) => x.id !== id))
            for (const x of products) if (x.size_guide_id === id) onProduct({ ...x, size_guide_id: null })
            if (value === id) onChange('')
            setEditor(null)
          }} />
      )}
    </>
  )
}
