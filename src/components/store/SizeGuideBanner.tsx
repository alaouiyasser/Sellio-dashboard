'use client'
// Products list: how many products let the buyer choose a size with nothing to help him, and one button that opens the
// store guide most of them need, already filled (lib/size-guide.ts guideGroups). Nothing when every product has its guide.
import { useState } from 'react'
import { Ruler } from 'lucide-react'
import type { Category, Product } from '@/lib/store-api'
import { guideGroups, sizedProducts, withoutGuide } from '@/lib/size-guide'
import { isSizeOption } from '@/lib/storefront'
import { tx } from '@/lib/i18n'
import SizeGuideEditor from './SizeGuideEditor'
import { btn, muted } from './ui'

/** The products after a guide was saved: some received it, others lost it. */
export const withGuide = (list: Product[], id: string, attached: string[], detached: string[]) =>
  list.map((x) => (attached.includes(x.id) ? { ...x, size_guide_id: id } : detached.includes(x.id) ? { ...x, size_guide_id: null } : x))

export default function SizeGuideBanner({ products, categories, onProducts }: { products: Product[]; categories: Category[]; onProducts: (change: (list: Product[]) => Product[]) => void }) {
  const [open, setOpen] = useState(false)
  const all = sizedProducts(products, isSizeOption, categories), missing = withoutGuide(all)
  const group = guideGroups(all)[0]
  // Nothing says what the articles are: the merchant picks the kind, starting from the first one.
  const [first] = missing
  return (
    <>
      {missing.length > 0 && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap', padding: 14, borderRadius: 12, border: '1px solid var(--border)', background: 'color-mix(in srgb, var(--warning) 8%, transparent)' }}>
          <Ruler size={20} style={{ color: 'var(--warning)', flexShrink: 0 }} aria-hidden />
          <div style={{ flex: '1 1 220px' }}>
            <strong style={{ fontSize: 14, color: 'var(--text)' }}>{missing.length === 1 ? tx('1 produit n’a pas de guide des tailles') : tx('{0} produits n’ont pas de guide des tailles', [missing.length])}</strong>
            <p style={{ ...muted, fontSize: 12.5 }}>{tx('Un seul guide par type d’article suffit pour toute la boutique, et le tableau se remplit tout seul.')}</p>
          </div>
          <button type="button" onClick={() => setOpen(true)} style={btn('primary')}><Ruler size={14} /> {tx('Créer le guide')}</button>
        </div>
      )}
      {open && (
        <SizeGuideEditor guide={null} scope="store" start={group ?? null} products={products} categories={categories}
          product={group || !first ? null : { id: first.product.id, name: first.name, category: first.category, sizeLabel: first.sizeLabel, sizes: first.sizes }}
          onClose={() => setOpen(false)} onDeleted={() => setOpen(false)}
          onSaved={(g, attached, detached) => { onProducts((list) => withGuide(list, g.id, attached, detached)); setOpen(false) }} />
      )}
    </>
  )
}
