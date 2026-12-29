'use client'
// « Produits de la catégorie » (Dec 2026): fill a category with products that already exist (search, tick several,
// « Ajouter »), order them by dragging the handle (mouse or finger) or with the arrows, take one out, or create a new
// product straight in it. Each change is saved at once (PUT /store/categories/:id/products, lib/category-products.ts).
// A product has one category: one added here leaves its old category, and the picker says which one.
import { useMemo, useRef, useState } from 'react'
import { toast } from 'sonner'
import { ChevronDown, ChevronUp, GripVertical, ListPlus, Image as ImageIcon, Loader2, Plus, Search, X } from 'lucide-react'
import { storeApi, type Category, type Product } from '@/lib/store-api'
import { applyPlaces, moveItem, pickerRows, placeLocally, productsOf } from '@/lib/category-products'
import { tx } from '@/lib/i18n'
import { btn, input, label, muted } from './ui'

const byPos = (a: Category, b: Category) => a.position - b.position

export default function CategoryProducts({ category, categories, products, onProducts, onNewProduct }: {
  /** The category opened (a main one shows its sub-categories as tabs). */
  category: Category; categories: Category[]; products: Product[]
  /** The products after a change (category and order), to show at once. */
  onProducts: (update: (list: Product[]) => Product[]) => void
  /** « Nouveau produit » in the category chosen. */
  onNewProduct: (categoryId: string) => void
}) {
  const kids = categories.filter((c) => c.parent_id === category.id).sort(byPos)
  // A main category whose products are all in its sub-categories opens on the first sub-category.
  const [target, setTarget] = useState(() => (kids.length && productsOf(products, category.id).length === 0 ? kids[0]!.id : category.id))
  const [picking, setPicking] = useState(false)
  const [saving, setSaving] = useState(false)
  const current = categories.find((c) => c.id === target) ?? category
  const list = useMemo(() => productsOf(products, current.id), [products, current.id])

  async function save(ids: string[]) {
    const before = products
    onProducts((x) => placeLocally(x, current.id, ids))
    setSaving(true)
    try {
      const changes = await storeApi.setCategoryProducts(current.id, ids)
      onProducts((x) => applyPlaces(x, changes))
    } catch (e) {
      onProducts(() => before)
      toast.error((e as Error).message)
    } finally { setSaving(false) }
  }

  const ids = list.map((p) => p.id)
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <span style={{ ...label, marginBottom: 0, flex: 1 }}>{tx('Produits de la catégorie')}</span>
        {saving && <Loader2 size={14} className="animate-spin" style={{ color: 'var(--text-muted)' }} aria-label={tx('Enregistrement…')} />}
      </div>

      {kids.length > 0 && (
        <div role="tablist" style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          {[category, ...kids].map((c) => {
            const on = c.id === current.id
            const n = productsOf(products, c.id).length
            return (
              <button key={c.id} type="button" role="tab" aria-selected={on} onClick={() => { setTarget(c.id); setPicking(false) }}
                style={{ padding: '6px 11px', borderRadius: 999, fontSize: 12.5, fontWeight: 600, cursor: 'pointer',
                  border: `1px solid ${on ? 'var(--brand)' : 'var(--border)'}`, background: on ? 'var(--brand)' : 'var(--bg)', color: on ? '#fff' : 'var(--text)' }}>
                {c.name} <span style={{ opacity: 0.75, fontWeight: 500 }}>{n}</span>
              </button>
            )
          })}
        </div>
      )}

      {list.length === 0
        ? <p style={{ ...muted, fontSize: 12.5, padding: '10px 12px', border: '1px dashed var(--border)', borderRadius: 10 }}>{tx('Aucun produit dans « {0} » pour l’instant.', [current.name])}</p>
        : <OrderList items={list} disabled={saving} onOrder={(next) => save(next)} onRemove={(id) => save(ids.filter((x) => x !== id))} />}

      {picking
        ? <Picker key={current.id} category={current} categories={categories} products={products} busy={saving}
            onCancel={() => setPicking(false)} onAdd={async (add) => { setPicking(false); await save([...ids, ...add]) }} />
        : (
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button type="button" onClick={() => setPicking(true)} disabled={saving} style={btn('ghost', saving)}><ListPlus size={14} /> {tx('Ajouter des produits existants')}</button>
            <button type="button" onClick={() => onNewProduct(current.id)} disabled={saving} style={btn('primary', saving)}><Plus size={14} /> {tx('Nouveau produit ici')}</button>
          </div>
        )}
      {list.length > 1 && !picking && <p style={{ ...muted, fontSize: 11.5 }}>{tx('Glissez un produit par la poignée pour changer l’ordre dans la boutique.')}</p>}
    </div>
  )
}

/** The products in order: drag the handle (mouse or finger), or the arrows; X takes it out of the category. */
function OrderList({ items, disabled, onOrder, onRemove }: {
  items: Product[]; disabled: boolean; onOrder: (ids: string[]) => void; onRemove: (id: string) => void
}) {
  const key = items.map((p) => p.id).join(',')
  // A drag belongs to the list it started on: if the list changes from outside, it is dropped.
  const [drag, setDrag] = useState<{ id: string; ids: string[]; key: string } | null>(null)
  const live = drag && drag.key === key ? drag : null
  const rows = useRef(new Map<string, HTMLDivElement>())
  const shown = live ? live.ids : items.map((p) => p.id)
  const byId = new Map(items.map((p) => [p.id, p]))

  function move(e: React.PointerEvent) {
    if (!live) return
    const y = e.clientY
    const others = live.ids.filter((id) => id !== live.id)
    let at = others.length
    for (let i = 0; i < others.length; i++) {
      const r = rows.current.get(others[i]!)?.getBoundingClientRect()
      if (r && y < r.top + r.height / 2) { at = i; break }
    }
    const next = [...others.slice(0, at), live.id, ...others.slice(at)]
    if (next.join() !== live.ids.join()) setDrag({ ...live, ids: next })
  }
  function end() {
    if (!live) return
    setDrag(null)
    if (live.ids.join() !== key) onOrder(live.ids)
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }} onPointerMove={move} onPointerUp={end} onPointerCancel={end}>
      {shown.map((id, i) => {
        const p = byId.get(id)
        if (!p) return null
        const dragging = live?.id === id
        return (
          <div key={id} ref={(el) => { if (el) rows.current.set(id, el); else rows.current.delete(id) }}
            style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '6px 8px', borderRadius: 10, border: `1px solid ${dragging ? 'var(--brand)' : 'var(--border)'}`,
              background: 'var(--card)', boxShadow: dragging ? '0 6px 18px rgba(0,0,0,.12)' : 'none', userSelect: 'none' }}>
            <button type="button" aria-label={tx('Déplacer « {0} »', [p.name])} disabled={disabled}
              onPointerDown={(e) => { if (disabled) return; e.preventDefault(); (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId); setDrag({ id, ids: shown, key }) }}
              style={{ background: 'none', border: 'none', padding: 4, cursor: disabled ? 'default' : 'grab', touchAction: 'none', color: 'var(--text-muted)', display: 'inline-flex' }}>
              <GripVertical size={16} />
            </button>
            <Thumb src={p.images?.[0]} />
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--text)', overflow: 'hidden', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', lineHeight: 1.3 }}>{p.name}</div>
              <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>{tx('{0} DH', [p.price])}{p.status === 'draft' ? ` · ${tx('Brouillon')}` : ''}</div>
            </div>
            <Mini label={tx('Monter')} disabled={disabled || i === 0} onClick={() => onOrder(moveItem(shown, i, i - 1))}><ChevronUp size={15} /></Mini>
            <Mini label={tx('Descendre')} disabled={disabled || i === shown.length - 1} onClick={() => onOrder(moveItem(shown, i, i + 1))}><ChevronDown size={15} /></Mini>
            <Mini label={tx('Retirer de la catégorie')} disabled={disabled} onClick={() => onRemove(id)}><X size={15} /></Mini>
          </div>
        )
      })}
    </div>
  )
}

/** The store's other products: search, tick several, « Ajouter ». */
function Picker({ category, categories, products, busy, onAdd, onCancel }: {
  category: Category; categories: Category[]; products: Product[]; busy: boolean
  onAdd: (ids: string[]) => void; onCancel: () => void
}) {
  const [query, setQuery] = useState('')
  const [picked, setPicked] = useState<string[]>([])
  const rows = useMemo(() => pickerRows(products, categories, category.id, query), [products, categories, category.id, query])
  const toggle = (id: string) => setPicked((x) => (x.includes(id) ? x.filter((y) => y !== id) : [...x, id]))
  const moving = picked.filter((id) => products.find((p) => p.id === id)?.category_id).length
  const allShown = rows.length > 0 && rows.every((r) => picked.includes(r.product.id))

  return (
    <div style={{ border: '1px solid var(--border)', borderRadius: 12, padding: 10, display: 'flex', flexDirection: 'column', gap: 8, background: 'var(--bg)' }}>
      <div style={{ position: 'relative' }}>
        <Search size={14} style={{ position: 'absolute', insetInlineStart: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} aria-hidden />
        <input autoFocus value={query} onChange={(e) => setQuery(e.target.value)} placeholder={tx('Rechercher un produit')} aria-label={tx('Rechercher un produit')}
          style={{ ...input, paddingInlineStart: 30 }} />
      </div>
      {rows.length > 1 && (
        <button type="button" onClick={() => setPicked((x) => (allShown ? x.filter((id) => !rows.some((r) => r.product.id === id)) : [...new Set([...x, ...rows.map((r) => r.product.id)])]))}
          style={{ alignSelf: 'flex-start', background: 'none', border: 'none', padding: 0, fontSize: 12, fontWeight: 600, color: 'var(--brand)', cursor: 'pointer' }}>
          {allShown ? tx('Tout désélectionner') : tx('Tout sélectionner ({0})', [rows.length])}
        </button>
      )}
      <div style={{ maxHeight: 280, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 4 }}>
        {rows.length === 0 && <p style={{ ...muted, fontSize: 12.5, padding: 8 }}>{query ? tx('Aucun produit ne correspond.') : tx('Tous vos produits sont déjà dans cette catégorie.')}</p>}
        {rows.map(({ product: p, where }) => {
          const on = picked.includes(p.id)
          return (
            <label key={p.id} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '6px 8px', borderRadius: 10, cursor: 'pointer',
              border: `1px solid ${on ? 'var(--brand)' : 'transparent'}`, background: on ? 'var(--card)' : 'transparent' }}>
              <input type="checkbox" checked={on} onChange={() => toggle(p.id)} style={{ width: 16, height: 16, accentColor: 'var(--brand)' }} />
              <Thumb src={p.images?.[0]} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--text)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{p.name}</div>
                <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>{where ? tx('Dans : {0}', [where]) : tx('Sans catégorie')}</div>
              </div>
            </label>
          )
        })}
      </div>
      {moving > 0 && <p style={{ ...muted, fontSize: 11.5, color: 'var(--warning)' }}>{tx('Un produit n’a qu’une catégorie : {0} produit(s) quitteront leur catégorie actuelle.', [moving])}</p>}
      <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
        <button type="button" onClick={onCancel} style={btn('ghost')}>{tx('Annuler')}</button>
        <button type="button" onClick={() => onAdd(picked)} disabled={busy || picked.length === 0} style={btn('primary', busy || picked.length === 0)}>
          <Plus size={14} /> {picked.length ? tx('Ajouter ({0})', [picked.length]) : tx('Ajouter')}
        </button>
      </div>
    </div>
  )
}

function Thumb({ src }: { src?: string }) {
  return src
    // eslint-disable-next-line @next/next/no-img-element
    ? <img src={src} alt="" style={{ width: 36, height: 36, borderRadius: 8, objectFit: 'cover', flexShrink: 0, border: '1px solid var(--border)' }} />
    : <div style={{ width: 36, height: 36, borderRadius: 8, flexShrink: 0, border: '1px dashed var(--border)', display: 'grid', placeItems: 'center', color: 'var(--text-muted)' }}><ImageIcon size={14} /></div>
}

function Mini({ children, label: l, disabled, onClick }: { children: React.ReactNode; label: string; disabled?: boolean; onClick: () => void }) {
  return (
    <button type="button" title={l} aria-label={l} disabled={disabled} onClick={onClick}
      style={{ background: 'none', border: 'none', padding: 4, borderRadius: 6, cursor: disabled ? 'default' : 'pointer', color: 'var(--text-muted)', opacity: disabled ? 0.3 : 1, display: 'inline-flex' }}>
      {children}
    </button>
  )
}
