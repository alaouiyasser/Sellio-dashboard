'use client'
// A pack: the merchant picks products he already has, gives ONE final price and customizes each article (name in the
// pack, colours / sizes offered, size guide). Rules in lib/store-packs.ts, checked again by the API (packs.ts).
import { useEffect, useMemo, useRef, useState } from 'react'
import { toast } from 'sonner'
import { ArrowDown, ArrowUp, Check, CopyPlus, ImagePlus, Layers, Loader2, Package, Pencil, Plus, Ruler, Search, Star, Trash2, TriangleAlert, X } from 'lucide-react'
import {
  isColorOption, productShippingMode, storeApi,
  type Category, type Product, type ShippingMode, type SizeGuide,
} from '@/lib/store-api'
import { isSizeOption } from '@/lib/storefront'
import { searchKey } from '@/lib/store-extras'
import { swatchColors } from '@/lib/store-colors'
import { PACK_LIMITS, articleNames, keptVariants, packProblem, packSaving, separatePrice } from '@/lib/store-packs'
import { docIsRich, docToPlain, docToTextarea, normalizeDoc, plainToDoc, type DescriptionDoc } from '@/lib/rich-description'
import { tx } from '@/lib/i18n'
import Swatch from '@/components/storefront/Swatch'
import RichDescriptionEditor from './RichDescriptionEditor'
import SizeGuideEditor from './SizeGuideEditor'
import { btn, card, chip, input, label, muted } from './ui'

const MAX_IMAGES = 10
interface Item { /** list key on this screen */ uid: number; key?: string; productId: string; label: string; allow: Record<string, string[]> | null }

const num = (s: string) => Number(String(s).replace(',', '.').trim())
const toLocalInput = (iso: string | null | undefined): string => {
  const t = iso ? new Date(iso) : null
  if (!t || Number.isNaN(t.getTime())) return ''
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${t.getFullYear()}-${pad(t.getMonth() + 1)}-${pad(t.getDate())}T${pad(t.getHours())}:${pad(t.getMinutes())}`
}
const iconBtn: React.CSSProperties = { width: 34, height: 34, display: 'grid', placeItems: 'center', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--card)', color: 'var(--text-muted)', cursor: 'pointer', flexShrink: 0 }
const box: React.CSSProperties = { padding: 12, borderRadius: 12, border: '1px solid var(--border)', background: 'var(--bg)' }

function Thumb({ src, size = 48 }: { src: string | undefined; size?: number }) {
  return src
    ? <img src={src} alt="" style={{ width: size, height: size, borderRadius: 10, objectFit: 'contain', background: 'var(--card)', border: '1px solid var(--border)', flexShrink: 0 }} />
    : <span style={{ width: size, height: size, borderRadius: 10, background: 'var(--border)', display: 'grid', placeItems: 'center', color: 'var(--text-muted)', flexShrink: 0 }}><Package size={18} /></span>
}

export default function PackEditor({ pack, products, categories, requireCategory, initialCategoryId = '', onSaved, onProduct, onClose }: {
  /** null = new pack */
  pack: Product | null
  products: Product[]; categories: Category[]; requireCategory: boolean; initialCategoryId?: string
  onSaved: () => void
  /** A product changed from here (its size guide). */
  onProduct: (p: Product) => void
  onClose: () => void
}) {
  const [items, setItems] = useState<Item[]>(() => (pack?.pack?.items ?? []).map((x, i) => ({ uid: i, key: x.key, productId: x.product_id, label: x.label ?? '', allow: x.allow })))
  const nextUid = useRef(items.length)
  const newItem = (x: Omit<Item, 'uid'>): Item => ({ uid: nextUid.current++, ...x })
  const [name, setName] = useState(pack?.name ?? '')
  const [price, setPrice] = useState(pack ? String(pack.price) : '')
  const [images, setImages] = useState<string[]>(pack?.images ?? [])
  const [categoryId, setCategoryId] = useState(pack?.category_id ?? initialCategoryId)
  const [doc, setDoc] = useState<DescriptionDoc | null>(() => normalizeDoc(pack?.description_doc) ?? plainToDoc(pack?.description ?? null))
  const [docDirty, setDocDirty] = useState(false)
  const [shipMode, setShipMode] = useState<ShippingMode>(productShippingMode(pack))
  const [shipFee, setShipFee] = useState(pack?.shipping_fee != null ? String(pack.shipping_fee) : '')
  const [countdown, setCountdown] = useState(toLocalInput(pack?.countdown_ends_at))
  const [picking, setPicking] = useState(!pack)
  const [query, setQuery] = useState('')
  const [guides, setGuides] = useState<SizeGuide[] | null>(null)
  const [guideFor, setGuideFor] = useState<{ product: Product; guide: SizeGuide | null } | null>(null)
  const [saving, setSaving] = useState(false)
  const [uploading, setUploading] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    storeApi.sizeGuides().then(setGuides).catch(() => setGuides(null))
  }, [])

  const byId = useMemo(() => new Map(products.map((p) => [p.id, p])), [products])
  /** Simple products on sale, with at least one variant. */
  const choosable = useMemo(() => products.filter((p) => !p.pack && p.status === 'active' && (p.store_variants?.length ?? 0) > 0), [products])
  const found = useMemo(() => {
    const words = searchKey(query).split(' ').filter(Boolean)
    return choosable.filter((p) => { const k = searchKey(p.name); return words.every((w) => k.includes(w)) })
  }, [choosable, query])
  const full = items.length >= PACK_LIMITS.max

  const names = articleNames(items.map((i) => ({ label: i.label, name: byId.get(i.productId)?.name ?? tx('Produit retiré') })))
  const separate = separatePrice(items.map((i) => ({ product_id: i.productId, allow: i.allow })), products)
  const save = packSaving(num(price), separate)
  const productPhotos = useMemo(() => [...new Set(items.flatMap((i) => byId.get(i.productId)?.images ?? []))], [items, byId])
  const suggestedName = items.length >= 2 ? `${tx('Pack')} ${[...new Set(names)].slice(0, 3).join(' + ')}`.slice(0, 120) : ''

  const patch = (id: number, p: Partial<Item>) => setItems((x) => x.map((i) => (i.uid === id ? { ...i, ...p } : i)))
  const move = (at: number, by: number) => setItems((x) => { const o = [...x]; const [i] = o.splice(at, 1); o.splice(at + by, 0, i); return o })
  const add = (productId: string) => { if (full) return; const it = newItem({ productId, label: '', allow: null }); setItems((x) => [...x, it]) }

  /** Offers or removes a value for this article; every value offered = no restriction, and at least one stays. */
  function toggleValue(item: Item, option: string, values: string[], value: string) {
    const cur = item.allow?.[option] ?? values
    const next = cur.includes(value) ? cur.filter((v) => v !== value) : values.filter((v) => cur.includes(v) || v === value)
    if (!next.length) { toast.error(tx('Gardez au moins un choix')); return }
    const allow = { ...(item.allow ?? {}) }
    if (next.length === values.length) delete allow[option]; else allow[option] = next
    patch(item.uid, { allow: Object.keys(allow).length ? allow : null })
  }

  /** The guide belongs to the product: saved on it at once, so its own page shows it too. */
  async function setGuide(product: Product, sizeGuideId: string | null) {
    try {
      const p = await storeApi.updateProduct(product.id, { sizeGuideId })
      onProduct({ ...product, size_guide_id: p.size_guide_id ?? null })
      toast.success(tx('Guide des tailles enregistré pour « {0} »', [product.name]))
    } catch (e) { toast.error((e as Error).message) }
  }

  async function upload(files: FileList | null) {
    if (!files?.length) return
    const room = MAX_IMAGES - images.length
    if (room <= 0) { toast.error(tx('{0} images au maximum', [MAX_IMAGES])); return }
    setUploading(true)
    try {
      for (const f of Array.from(files).slice(0, room)) {
        try { const url = await storeApi.uploadImage(f); setImages((i) => [...i, url]) } catch (e) { toast.error((e as Error).message) }
      }
    } finally { setUploading(false); if (fileRef.current) fileRef.current.value = '' }
  }
  const togglePhoto = (u: string) => {
    if (!images.includes(u) && images.length >= MAX_IMAGES) { toast.error(tx('{0} images au maximum', [MAX_IMAGES])); return }
    setImages((x) => (x.includes(u) ? x.filter((y) => y !== u) : [...x, u]))
  }

  async function submit() {
    if (!items.length) { toast.error(tx('Ajoutez au moins un article au pack')); return }
    const broken = items.findIndex((i) => ['missing', 'hidden', 'empty'].includes(packProblem(byId.get(i.productId), i.allow) ?? ''))
    if (broken >= 0) { toast.error(tx('« {0} » ne peut pas être vendu dans ce pack : remplacez-le ou retirez-le', [names[broken]])); return }
    if (name.trim().length < 2) { toast.error(tx('Donnez un nom au pack')); return }
    if (!(num(price) > 0)) { toast.error(tx('Indiquez le prix du pack')); return }
    if (requireCategory && !categories.some((c) => c.id === categoryId)) { toast.error(tx('Choisissez la catégorie du pack')); return }
    const withFee = shipMode === 'custom' || shipMode === 'surcharge'
    if (withFee && !(shipFee.trim() !== '' && num(shipFee) >= 0)) { toast.error(tx(shipMode === 'custom' ? 'Indiquez les frais de livraison du produit' : 'Supplément de livraison invalide')); return }
    const end = countdown ? new Date(countdown).getTime() : NaN
    const unchangedEnd = countdown === toLocalInput(pack?.countdown_ends_at)
    if (countdown && !(end > Date.now()) && !unchangedEnd) { toast.error(tx('La date de fin du compte à rebours doit être dans le futur')); return }
    setSaving(true)
    try {
      const body = {
        name: name.trim(), price: num(price), images, categoryId: categoryId || null, status: 'active' as const,
        ...(docDirty && (docIsRich(doc) ? { description: docToPlain(doc) || null, descriptionDoc: doc } : { description: docToTextarea(doc).trim() || null, descriptionDoc: null })),
        shippingMode: shipMode, shippingFee: withFee ? num(shipFee) : null,
        countdownEndsAt: end > Date.now() ? new Date(end).toISOString() : null,
        pack: { items: items.map((i) => ({ ...(i.key && { key: i.key }), productId: i.productId, label: i.label.trim() || null, allow: i.allow })) },
      }
      if (pack) await storeApi.updateProduct(pack.id, body); else await storeApi.createProduct(body)
      toast.success(tx(pack ? 'Pack enregistré' : 'Pack créé : il est en vente dans votre boutique'))
      onSaved()
    } catch (e) { toast.error((e as Error).message) }
    finally { setSaving(false) }
  }

  const tops = categories.filter((c) => !c.parent_id).sort((a, b) => a.position - b.position)
  const step = (n: number, title: string, hint?: string) => (
    <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10, marginBottom: 12 }}>
      <span aria-hidden style={{ width: 24, height: 24, borderRadius: 999, background: 'color-mix(in srgb, var(--brand) 14%, transparent)', color: 'var(--brand)', fontSize: 12.5, fontWeight: 700, display: 'grid', placeItems: 'center', flexShrink: 0 }}>{n}</span>
      <div><strong style={{ fontSize: 14.5, color: 'var(--text)' }}>{title}</strong>{hint && <p style={{ ...muted, fontSize: 12.5, marginTop: 2 }}>{hint}</p>}</div>
    </div>
  )

  return (
    <div style={{ ...card, display: 'flex', flexDirection: 'column', gap: 26 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
        <strong style={{ fontSize: 16, color: 'var(--text)', display: 'inline-flex', alignItems: 'center', gap: 8 }}><Layers size={18} style={{ color: 'var(--brand)' }} /> {pack ? tx('Modifier le pack') : tx('Nouveau pack')}</strong>
        <button type="button" onClick={onClose} aria-label={tx('Fermer')} style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}><X size={18} /></button>
      </div>

      {/* 1. Articles */}
      <section>
        {step(1, tx('Les articles du pack'), tx('Choisissez parmi vos produits. Le client choisit la taille et la couleur de chaque article, et le stock de chaque produit est suivi comme d’habitude.'))}
        {choosable.length === 0 && items.length === 0 ? (
          <p style={{ ...muted, ...box }}>{tx('Ajoutez d’abord vos produits à la boutique, avec leurs tailles et leur stock : vous pourrez ensuite les réunir en pack.')}</p>
        ) : (
          <div style={{ display: 'grid', gap: 10 }}>
            {items.map((it, at) => {
              const p = byId.get(it.productId)
              const problem = packProblem(p, it.allow)
              const kept = keptVariants(p, it.allow)
              const prices = kept.map((v) => Number(v.price) || 0)
              const stock = kept.reduce((n, v) => n + (Number(v.stock) || 0), 0)
              const sizeOption = (p?.option_defs ?? []).find((o) => isSizeOption(o.name) && o.values.length > 0)
              const guide = guides?.find((g) => g.id === p?.size_guide_id) ?? null
              return (
                <div key={it.uid} style={{ ...box, borderColor: problem ? 'var(--warning)' : 'var(--border)' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                    <Thumb src={p?.images?.[0]} size={52} />
                    <div style={{ flex: '1 1 150px', minWidth: 0 }}>
                      <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--text)', overflowWrap: 'anywhere' }}>{p?.name ?? tx('Produit retiré')}</div>
                      {prices.length > 0 && <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{Math.max(...prices) > Math.min(...prices) && <>{tx('À partir de')} </>}{tx('{0} DH · stock {1}', [Math.min(...prices), stock])}</div>}
                    </div>
                    <div style={{ display: 'flex', gap: 6, marginInlineStart: 'auto' }}>
                      <button type="button" style={{ ...iconBtn, opacity: at === 0 ? 0.4 : 1 }} disabled={at === 0} onClick={() => move(at, -1)} aria-label={tx('Monter')} title={tx('Monter')}><ArrowUp size={15} /></button>
                      <button type="button" style={{ ...iconBtn, opacity: at === items.length - 1 ? 0.4 : 1 }} disabled={at === items.length - 1} onClick={() => move(at, 1)} aria-label={tx('Descendre')} title={tx('Descendre')}><ArrowDown size={15} /></button>
                      <button type="button" style={{ ...iconBtn, opacity: full ? 0.4 : 1 }} disabled={full || !p} title={tx('Ajouter le même article une 2e fois')} aria-label={tx('Ajouter le même article une 2e fois')}
                        onClick={() => { const twin = newItem({ productId: it.productId, label: it.label, allow: it.allow }); setItems((x) => [...x.slice(0, at + 1), twin, ...x.slice(at + 1)]) }}><CopyPlus size={15} /></button>
                      <button type="button" style={{ ...iconBtn, color: 'var(--destructive)' }} onClick={() => setItems((x) => x.filter((i) => i.uid !== it.uid))} aria-label={tx('Retirer')} title={tx('Retirer')}><Trash2 size={15} /></button>
                    </div>
                  </div>
                  {problem && (
                    <p role="status" style={{ ...muted, fontSize: 12.5, marginTop: 8, color: 'var(--warning)', display: 'flex', alignItems: 'center', gap: 6 }}>
                      <TriangleAlert size={14} style={{ flexShrink: 0 }} />
                      {problem === 'missing' ? tx('Ce produit n’est plus dans votre boutique : retirez-le du pack.')
                        : problem === 'hidden' ? tx('Ce produit n’est pas en vente : le pack non plus.')
                          : problem === 'empty' ? tx('Aucune variante ne correspond aux choix gardés.')
                            : tx('En rupture de stock : le pack s’affiche épuisé tant que cet article l’est.')}
                    </p>
                  )}
                  {p && (
                    <div style={{ display: 'grid', gap: 12, marginTop: 12 }}>
                      <label style={{ display: 'block' }}>
                        <span style={label}>{tx('Nom affiché dans le pack (facultatif)')}</span>
                        <input value={it.label} maxLength={PACK_LIMITS.label} placeholder={p.name} onChange={(e) => patch(it.uid, { label: e.target.value })} style={{ ...input, background: 'var(--card)' }} />
                      </label>
                      {(p.option_defs ?? []).filter((o) => o.values.length > 1).map((o) => {
                        const offered = it.allow?.[o.name] ?? o.values
                        return (
                          <div key={o.name} role="group" aria-label={o.name}>
                            <span style={label}>{tx('{0} : choix proposés au client ({1}/{2})', [o.name, offered.length, o.values.length])}</span>
                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                              {o.values.map((v) => {
                                const on = offered.includes(v)
                                return (
                                  <button key={v} type="button" aria-pressed={on} onClick={() => toggleValue(it, o.name, o.values, v)} style={{ ...chip(on), ...(!on && { opacity: 0.65, textDecoration: 'line-through' }) }}>
                                    {isColorOption(o.name) && <span style={{ display: 'inline-flex', borderRadius: '50%', ...(on && { boxShadow: '0 0 0 1.5px #ffffff', marginInlineEnd: 3 }) }}><Swatch colors={swatchColors(o, v)} size={12} bg="#ffffff" /></span>}{v}
                                  </button>
                                )
                              })}
                            </div>
                          </div>
                        )
                      })}
                      {sizeOption && guides !== null && (
                        <div>
                          <span style={{ ...label, display: 'flex', alignItems: 'center', gap: 6 }}><Ruler size={13} /> {tx('Guide des tailles de cet article')}</span>
                          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                            <select value={guide?.id ?? ''} onChange={(e) => setGuide(p, e.target.value || null)} aria-label={tx('Guide des tailles')} style={{ ...input, background: 'var(--card)', flex: '1 1 180px', width: 'auto' }}>
                              <option value="">{tx('Aucun guide')}</option>
                              {guides.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
                            </select>
                            {/* Side by side, also on a phone. */}
                            <span style={{ display: 'flex', gap: 8, flexWrap: 'wrap', flex: '0 1 auto' }}>
                              {guide && <button type="button" onClick={() => setGuideFor({ product: p, guide })} style={{ ...btn('ghost'), padding: '10px 12px' }}><Pencil size={14} /> {tx('Modifier')}</button>}
                              <button type="button" onClick={() => setGuideFor({ product: p, guide: null })} style={{ ...btn('ghost'), padding: '10px 12px' }}><Plus size={14} /> {tx('Nouveau guide')}</button>
                            </span>
                          </div>
                          {!guide && <p style={{ ...muted, fontSize: 12.5, marginTop: 6, color: 'var(--warning)' }}>{tx('Sans guide, le client choisit sa taille sans vos mesures : ajoutez-en un pour éviter les retours.')}</p>}
                          {guideFor?.product.id === p.id && items.findIndex((x) => x.productId === p.id) === at && (
                            <div style={{ marginTop: 10 }}>
                              <SizeGuideEditor guide={guideFor.guide} product={p} products={products} sizeLabel={sizeOption.name} productSizes={sizeOption.values} onClose={() => setGuideFor(null)}
                                onSaved={(g, attached) => {
                                  setGuides((gs) => ((gs ?? []).some((x) => x.id === g.id) ? (gs ?? []).map((x) => (x.id === g.id ? g : x)) : [...(gs ?? []), g]))
                                  setGuideFor(null)
                                  for (const x of products) if (attached.includes(x.id)) onProduct({ ...x, size_guide_id: g.id })
                                }}
                                onDeleted={(id) => {
                                  setGuides((gs) => (gs ?? []).filter((x) => x.id !== id))
                                  setGuideFor(null)
                                  for (const x of products) if (x.size_guide_id === id) onProduct({ ...x, size_guide_id: null })
                                }} />
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )
            })}

            {picking && !full ? (
              <div style={{ ...box, borderStyle: 'dashed' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
                  <div style={{ position: 'relative', flex: 1 }}>
                    <Search size={15} aria-hidden style={{ position: 'absolute', insetInlineStart: 12, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)', pointerEvents: 'none' }} />
                    <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={tx('Rechercher un produit')} aria-label={tx('Rechercher un produit')} style={{ ...input, background: 'var(--card)', paddingInlineStart: 36 }} />
                  </div>
                  {items.length > 0 && <button type="button" onClick={() => setPicking(false)} style={btn('ghost')}><Check size={14} /> {tx('Terminé')}</button>}
                </div>
                <div style={{ display: 'grid', gap: 6, maxHeight: 320, overflowY: 'auto' }}>
                  {found.map((p) => {
                    const n = items.filter((i) => i.productId === p.id).length
                    const low = Math.min(...(p.store_variants ?? []).map((v) => Number(v.price) || 0))
                    return (
                      <button key={p.id} type="button" onClick={() => add(p.id)} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: 8, borderRadius: 10, border: `1px solid ${n ? 'var(--brand)' : 'var(--border)'}`, background: 'var(--card)', color: 'var(--text)', cursor: 'pointer', textAlign: 'start', font: 'inherit' }}>
                        <Thumb src={p.images?.[0]} size={42} />
                        <span style={{ flex: 1, minWidth: 0 }}>
                          <span style={{ display: 'block', fontSize: 13.5, fontWeight: 600, overflowWrap: 'anywhere' }}>{p.name}</span>
                          <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>{tx('{0} DH', [low])}{(p.option_defs ?? []).length > 0 && ` · ${(p.option_defs ?? []).map((o) => o.name).join(', ')}`}</span>
                        </span>
                        {n > 0 && <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--brand)' }}>{tx('× {0} dans le pack', [n])}</span>}
                        <Plus size={16} style={{ color: 'var(--brand)', flexShrink: 0 }} />
                      </button>
                    )
                  })}
                  {found.length === 0 && <p style={{ ...muted, padding: 8 }}>{tx('Aucun produit ne correspond.')}</p>}
                </div>
              </div>
            ) : (
              <button type="button" onClick={() => setPicking(true)} disabled={full} style={{ ...btn('ghost', full), borderStyle: 'dashed', padding: 12 }}>
                <Plus size={15} /> {full ? tx('{0} articles au maximum', [PACK_LIMITS.max]) : tx('Ajouter un article')}
              </button>
            )}
          </div>
        )}
      </section>

      {/* 2. Price */}
      <section>
        {step(2, tx('Le prix du pack'), tx('Un seul prix final pour tous les articles, quelle que soit la taille choisie.'))}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14, alignItems: 'flex-end' }}>
          <label style={{ flex: '0 1 180px' }}>
            <span style={label}>{tx('Prix du pack (DH)')}</span>
            <input inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} style={{ ...input, fontSize: 18, fontWeight: 700 }} />
          </label>
          {separate !== null && (
            <div style={{ flex: '1 1 220px' }}>
              <span style={label}>{tx('Achetés séparément : {0} DH', [separate])}</span>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                {[10, 15, 20].map((pct) => {
                  const v = Math.max(1, Math.round(separate * (1 - pct / 100)))
                  return <button key={pct} type="button" onClick={() => setPrice(String(v))} aria-pressed={num(price) === v} style={chip(num(price) === v)}><span dir="ltr">-{pct}%</span> · {tx('{0} DH', [v])}</button>
                })}
              </div>
            </div>
          )}
        </div>
        {separate !== null && num(price) > 0 && (
          <p role="status" style={{ ...muted, marginTop: 10, color: save ? 'var(--success)' : 'var(--text-muted)' }}>
            {save ? tx('Votre page affiche {0} DH au lieu de {1} DH : le client économise {2} DH ({3} %).', [num(price), separate, save.amount, save.percent])
              : tx('Le pack n’est pas moins cher que les articles séparés : aucun prix barré ne sera affiché.')}
          </p>
        )}
      </section>

      {/* 3. Photos */}
      <section>
        {step(3, tx('Les photos'), tx('Ajoutez les photos du pack porté ou réuni, et reprenez celles de vos produits. La première est la photo principale.'))}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          {images.map((u, i) => (
            <div key={u} style={{ position: 'relative', width: 76, height: 76 }}>
              <img src={u} alt="" style={{ width: 76, height: 76, objectFit: 'contain', background: 'var(--bg)', borderRadius: 10, border: i === 0 ? '2px solid var(--brand)' : '1px solid var(--border)' }} />
              <button type="button" aria-label={tx('Retirer')} onClick={() => togglePhoto(u)} style={{ position: 'absolute', top: -6, insetInlineEnd: -6, width: 22, height: 22, borderRadius: 999, border: 'none', background: 'var(--destructive)', color: '#fff', display: 'grid', placeItems: 'center', cursor: 'pointer' }}><X size={12} /></button>
              {i > 0 && <button type="button" onClick={() => setImages((x) => [u, ...x.filter((y) => y !== u)])} title={tx('Photo principale')} aria-label={tx('Photo principale')} style={{ position: 'absolute', bottom: 3, insetInlineStart: 3, width: 22, height: 22, borderRadius: 6, border: 'none', background: 'rgba(0,0,0,.6)', color: '#fff', cursor: 'pointer', display: 'grid', placeItems: 'center' }}><Star size={12} fill="currentColor" /></button>}
            </div>
          ))}
          {images.length < MAX_IMAGES && (
            <button type="button" onClick={() => fileRef.current?.click()} disabled={uploading} aria-label={tx('Ajouter des photos')} style={{ width: 76, height: 76, borderRadius: 10, border: '1px dashed var(--border)', background: 'var(--bg)', color: 'var(--text-muted)', display: 'grid', placeItems: 'center', cursor: 'pointer' }}>
              {uploading ? <Loader2 size={18} className="animate-spin" /> : <ImagePlus size={20} />}
            </button>
          )}
          <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" multiple hidden onChange={(e) => upload(e.target.files)} />
        </div>
        {productPhotos.length > 0 && (
          <div style={{ marginTop: 12 }}>
            <span style={label}>{tx('Photos de vos produits : touchez pour les ajouter')}</span>
            <div style={{ display: 'flex', gap: 8, overflowX: 'auto', paddingBottom: 4 }}>
              {productPhotos.map((u) => {
                const on = images.includes(u)
                return (
                  <button key={u} type="button" aria-pressed={on} onClick={() => togglePhoto(u)} aria-label={on ? tx('Retirer cette photo du pack') : tx('Ajouter cette photo au pack')} style={{ position: 'relative', padding: 0, border: 'none', background: 'none', cursor: 'pointer', flexShrink: 0, borderRadius: 10 }}>
                    <img src={u} alt="" style={{ display: 'block', width: 60, height: 60, objectFit: 'contain', background: 'var(--bg)', borderRadius: 10, border: `2px solid ${on ? 'var(--brand)' : 'var(--border)'}`, opacity: on ? 1 : 0.8 }} />
                    {on && <span aria-hidden style={{ position: 'absolute', top: 4, insetInlineEnd: 4, width: 18, height: 18, borderRadius: 999, background: 'var(--brand)', color: '#fff', display: 'grid', placeItems: 'center' }}><Check size={11} /></span>}
                  </button>
                )
              })}
            </div>
          </div>
        )}
        {images.length === 0 && <p style={{ ...muted, fontSize: 12.5, marginTop: 8 }}>{tx('Sans photo choisie, la page montre la première photo de chaque article.')}</p>}
      </section>

      {/* 4. Name, category, description */}
      <section>
        {step(4, tx('Le nom et la description'))}
        <div style={{ display: 'grid', gap: 12 }}>
          <div>
            <span style={label}>{tx('Nom du pack')}</span>
            <input value={name} onChange={(e) => setName(e.target.value)} maxLength={120} aria-label={tx('Nom du pack')} placeholder={tx('Exemple : Pack tenue complète')} style={input} />
            {suggestedName && name.trim() !== suggestedName && !name.trim() && (
              <button type="button" onClick={() => setName(suggestedName)} style={{ ...chip(false), marginTop: 8, textAlign: 'start' }}>{tx('Utiliser « {0} »', [suggestedName])}</button>
            )}
          </div>
          {(requireCategory || tops.length > 0) && (
            <div>
              <span style={label}>{tx('Catégorie')}{requireCategory && ' *'}</span>
              <select value={categoryId} onChange={(e) => setCategoryId(e.target.value)} aria-label={tx('Catégorie')} style={input}>
                {requireCategory ? <option value="" disabled>{tx('Choisissez une catégorie')}</option> : <option value="">{tx('Sans catégorie')}</option>}
                {tops.map((t) => [
                  <option key={t.id} value={t.id}>{t.name}</option>,
                  ...categories.filter((c) => c.parent_id === t.id).sort((a, b) => a.position - b.position).map((c) => <option key={c.id} value={c.id}>{`— ${c.name}`}</option>),
                ])}
              </select>
            </div>
          )}
          <div>
            <span style={label}>{tx('Description')}</span>
            <RichDescriptionEditor doc={doc} resetKey={0} onChange={(d) => { setDoc(d); setDocDirty(true) }} />
          </div>
        </div>
      </section>

      {/* 5. Delivery, countdown */}
      <section>
        {step(5, tx('Livraison et offre limitée (facultatif)'))}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 12 }}>
          <div>
            <span style={label}>{tx('Livraison de ce pack')}</span>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <select value={shipMode} onChange={(e) => setShipMode(e.target.value as ShippingMode)} aria-label={tx('Livraison de ce pack')} style={{ ...input, flex: '1 1 180px', width: 'auto' }}>
                <option value="store">{tx('Frais de la boutique')}</option>
                <option value="custom">{tx('Frais propres à ce produit')}</option>
                <option value="surcharge">{tx('Frais de la boutique + supplément')}</option>
                <option value="free">{tx('Livraison gratuite')}</option>
                <option value="included">{tx('Livraison incluse dans le prix')}</option>
              </select>
              {(shipMode === 'custom' || shipMode === 'surcharge') && (
                <input inputMode="decimal" value={shipFee} onChange={(e) => setShipFee(e.target.value)} placeholder="DH" aria-label={tx(shipMode === 'custom' ? 'Frais de livraison du produit (DH)' : 'Supplément de livraison (DH)')} style={{ ...input, flex: '0 1 90px', width: 'auto' }} />
              )}
            </div>
            <p style={{ ...muted, fontSize: 12, marginTop: 6 }}>{tx('Le pack compte comme un seul produit pour la livraison.')}</p>
          </div>
          <div>
            <span style={label}>{tx('Fin de l’offre — compte à rebours (facultatif)')}</span>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
              <input type="datetime-local" value={countdown} onChange={(e) => setCountdown(e.target.value)} aria-label={tx('Fin de l’offre — compte à rebours (facultatif)')} style={{ ...input, width: 'auto' }} />
              {countdown && <button type="button" onClick={() => setCountdown('')} style={btn('ghost')}>{tx('Retirer')}</button>}
            </div>
          </div>
        </div>
      </section>

      <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', alignItems: 'center', flexWrap: 'wrap', borderTop: '1px solid var(--border)', paddingTop: 16 }}>
        <span style={{ ...muted, marginInlineEnd: 'auto' }}>{items.length > 0 && (items.length === 1 ? tx('1 article') : tx('{0} articles', [items.length]))}{items.length > 0 && num(price) > 0 && ` · ${tx('{0} DH', [num(price)])}`}</span>
        <button type="button" onClick={onClose} style={btn('ghost')}>{tx('Annuler')}</button>
        <button type="button" onClick={submit} disabled={saving || uploading} style={btn('primary', saving || uploading)}>
          {saving && <Loader2 size={14} className="animate-spin" />} {pack ? tx('Enregistrer le pack') : tx('Créer le pack')}
        </button>
      </div>
    </div>
  )
}
