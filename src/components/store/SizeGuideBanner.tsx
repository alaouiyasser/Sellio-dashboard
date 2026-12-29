'use client'
// Products list: how many products let the buyer choose a size with no guide, and one button that opens the editor on them,
// already filled for the kind of article most of them share (lib/size-guide.ts). Nothing when every product has its guide.
import { useState } from 'react'
import { Ruler } from 'lucide-react'
import type { Product } from '@/lib/store-api'
import { firstWithoutGuide, withoutGuide, type SizedProduct } from '@/lib/size-guide'
import { isSizeOption } from '@/lib/storefront'
import { tx } from '@/lib/i18n'
import SizeGuideEditor from './SizeGuideEditor'
import { btn, muted } from './ui'

export default function SizeGuideBanner({ products, onProducts }: { products: Product[]; onProducts: (change: (list: Product[]) => Product[]) => void }) {
  const [open, setOpen] = useState<SizedProduct<Product> | null>(null)
  const missing = withoutGuide(products, isSizeOption)
  return (
    <>
      {missing.length > 0 && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap', padding: 14, borderRadius: 12, border: '1px solid var(--border)', background: 'color-mix(in srgb, var(--warning) 8%, transparent)' }}>
          <Ruler size={20} style={{ color: 'var(--warning)', flexShrink: 0 }} aria-hidden />
          <div style={{ flex: '1 1 220px' }}>
            <strong style={{ fontSize: 14, color: 'var(--text)' }}>{missing.length === 1 ? tx('1 produit n’a pas de guide des tailles') : tx('{0} produits n’ont pas de guide des tailles', [missing.length])}</strong>
            <p style={{ ...muted, fontSize: 12.5 }}>{tx('Choisissez le type d’article, le tableau se remplit tout seul, pour plusieurs produits à la fois.')}</p>
          </div>
          <button type="button" onClick={() => setOpen(firstWithoutGuide(missing))} style={btn('primary')}><Ruler size={14} /> {tx('Créer le guide')}</button>
        </div>
      )}
      {open && (
        <SizeGuideEditor guide={null} product={open.product} sizeLabel={open.sizeLabel} productSizes={open.sizes} products={products}
          onClose={() => setOpen(null)} onDeleted={() => setOpen(null)}
          onSaved={(g, attached) => { onProducts((list) => list.map((x) => (attached.includes(x.id) ? { ...x, size_guide_id: g.id } : x))); setOpen(null) }} />
      )}
    </>
  )
}
