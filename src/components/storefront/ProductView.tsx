'use client'
// One product. Boutique: photos, options, « Commander maintenant » (this product's COD form, opened under the
// buttons) and « Ajouter au panier », then « Vous aimerez aussi ». Landing / both: the product's
// landing (hero band, photos, then the COD form; « both » can also add to the cart).
// « Conversion » theme, boutique: no « Commander maintenant » step, the COD form is already open under the options.
// Blocks and their order: productBlocks() in lib/storefront.ts.
import { useEffect, useMemo, useState } from 'react'
import { Banknote, Clock, Expand, RotateCcw, ShoppingBag, Truck, X } from 'lucide-react'
import { colorOptionOf, galleryFor, isColorOption, swatchColors } from '@/lib/store-colors'
import { priceView } from '@/lib/store-price'
import {
  countdownLeft, deliveryBadge, enabledSections, hasCart, hasDirectOrder, isSizeOption, lineTotal, productBlocks, sizeGuideOf, sizeOptions, soldOutSizes, valueAvailable, variantFor, variantLabelOf,
  ORDER_LIMITS, type OrderLine, type PageBlock, type PublicProduct, type PublicStore,
} from '@/lib/storefront'
import { firstPicks, packChoice, packLineKey, packSaving } from '@/lib/store-packs'
import { addedToast, OrderForm, Qty, useCart, type SummaryLine } from './cart'
import PackChooser, { packArticleId } from './PackChooser'
import Swatch from './Swatch'
import { SizeHint, optionValue } from './SizeFinder'
import { SizeGuideLink } from './SizeGuideModal'
import StickyOrderBar, { CTA_ATTR } from './StickyOrderBar'
import { guideForSizes, optionName, sizeText } from '@/lib/size-guide'
import { productEvent, track } from '@/lib/meta-pixel'
import { tiktokProps, ttTrack } from '@/lib/tiktok-pixel'
import RichDescription from './RichDescription'
import Lightbox, { type LightboxLabels } from './Lightbox'
import { useStoreLang } from './lang'
import ZoomButton, { type ZoomStart } from './ZoomButton'
import { ProductReviews, RatingLine } from './Reviews'
import type { PublicReview } from '@/lib/store-reviews'
import { buyBoxLines, type BuyBoxLine } from '@/lib/store-buybox'
import { EditSlot, EditText, PhotoSlotIcon, useStoreEdit } from './edit'
import {
  Benefits, Block, Delivery, Faq, Footer, Gallery, HowItWorks, HowToUse, Img, Price, ProductRow, SizeGuide, Trust,
  btnStyle, ghostBtnStyle, lookOf, priceOf, type Look,
} from './kit'

export default function ProductView({ store, product: p, base, preview, reviews, related }: {
  store: PublicStore; product: PublicProduct; base: string; preview: boolean; reviews?: PublicReview[]
  /** « Vous aimerez aussi » (boutique only), from the API; absent = nothing. */
  related?: PublicProduct[]
}) {
  const { lang } = useStoreLang()
  const l = lookOf(store, base, lang)
  const cart = useCart()
  // The dashboard's editor (components/store/studio): the empty parts of the product show as « + » boxes to fill.
  const editing = useStoreEdit() !== null
  const defs = useMemo(() => (p.option_defs ?? []).filter((d) => d.values.length > 0), [p])
  // Pre-select the only value of an option, and the first in-stock variant's values otherwise.
  const [chosen, setChosen] = useState<Record<string, string>>(() => {
    const first = p.variants.find((v) => v.inStock) ?? p.variants[0]
    return Object.fromEntries(defs.map((d) => [d.name, d.values.length === 1 ? d.values[0] : first?.options?.[d.name] ?? '']).filter(([, v]) => v))
  })
  const [qty, setQty] = useState(1)
  // Boutique « Commander maintenant »: this product's COD form, opened under the buttons (n: scroll to it on each open).
  const [buyNow, setBuyNow] = useState<{ open: boolean; n: number }>({ open: false, n: 0 })
  // « Guide des tailles »: only with a guide AND a size option (the link sits next to that option).
  const sizeGuide = useMemo(() => sizeGuideOf(p), [p])
  const soldOutGuideSizes = useMemo(() => (sizeGuide ? soldOutSizes(p, sizeGuide.option) : new Set<string>()), [p, sizeGuide])

  // A pack: the buyer chooses inside each article (PackChooser); the pack itself has one price and no options.
  const pack = p.pack ?? null
  const articles = useMemo(() => p.pack?.items ?? [], [p])
  const [picks, setPicks] = useState(() => firstPicks(articles, isSizeOption))
  const choice = useMemo(() => packChoice(articles, picks), [articles, picks])
  // « Commander » pressed before every size was chosen: the articles still to choose are outlined.
  const [asked, setAsked] = useState(false)
  const saving = pack && packSaving(p.price, pack.separate)

  const variant = variantFor(p, chosen)
  const unit = variant?.price ?? priceOf(p).price
  const total = lineTotal(unit, qty, p.bundle_offers)
  const missing = defs.filter((d) => !chosen[d.name]).map((d) => d.name)
  const soldOut = !!variant && !variant.inStock
  const canBuy = pack ? pack.available && choice.ready : !!variant && variant.inStock
  /** Nothing to do on this page: the order buttons are off. A pack with a size still to choose keeps them on (they show it). */
  const blocked = pack ? !pack.available || !articles.length : !canBuy
  const orderLines: OrderLine[] = !canBuy ? [] : pack ? [{ packId: p.id, choices: choice.choices, quantity: qty }] : [{ variantId: variant!.id, quantity: qty }]
  const orderSummary: SummaryLine[] = !canBuy ? [] : [{
    name: p.name, variant: pack ? choice.contents : variantLabelOf(variant!.options, defs), ...(pack && { pack: true }), quantity: qty, total, image: variant?.imageUrl ?? p.images?.[0] ?? null,
  }]
  // Photos: once the buyer picks a colour that has its own photos (option_defs[].images), that
  // colour's photos then the shared ones (not linked to any colour); else the variant's photo first,
  // then every photo (lib/store-colors.ts galleryFor). The pre-selected colour does not filter.
  const colorDef = useMemo(() => colorOptionOf(defs), [defs])
  const [colorPicked, setColorPicked] = useState(false)
  const chosenColor = colorDef && colorPicked ? chosen[colorDef.name] ?? null : null
  const images = galleryFor(p.images, colorDef, chosenColor, variant?.imageUrl)
  // The photo the buyer clicked, else the first one of the list.
  const [picked, setPicked] = useState<string | null>(null)
  const mainImage = (picked && images.includes(picked) ? picked : null) ?? images[0] ?? null
  // Full-screen viewer (zoom): the list it was opened from, the photo to start on and how it was opened (tap or pinch).
  const [viewer, setViewer] = useState<{ list: string[]; at: number; start: ZoomStart } | null>(null)
  const openMain = (start: ZoomStart) => { if (mainImage) setViewer({ list: images, at: Math.max(0, images.indexOf(mainImage)), start }) }

  const blocks = productBlocks(store)
  const on = enabledSections(store)
  // The table of the guide, with the buyer's current pick (highlighted live, wherever the selector is).
  const guideTable = sizeGuide && { guide: guideForSizes(sizeGuide.guide, sizeGuide.option.values), sizeLabel: sizeGuide.option.name, chosen: chosen[sizeGuide.option.name], soldOut: soldOutGuideSizes }
  const landing = hasDirectOrder(store)
  const withCart = hasCart(store) && !!cart
  // « Conversion » (boutique product page): the COD form is open from the start, nothing to tap before typing.
  const formOpen = l.conversion && !landing

  // Lines under the order buttons: cash on delivery, the store's delivery text, its return policy (lib/store-buybox.ts).
  const trustLines = buyBoxLines(store, {
    delivery: blocks.includes('delivery') && !!(store.delivery_text?.trim() || store.return_text?.trim() || store.city?.trim()),
    faq: blocks.includes('faq'),
  })

  const firstOpen = choice.articles.find((x) => x.state !== 'ready')
  const status = pack ? (blocked ? l.tr('Ce pack n’est pas disponible pour le moment.')
    : !firstOpen ? null
      : firstOpen.state === 'missing' ? l.tr('Choisissez : {0}', [`${firstOpen.name} (${firstOpen.missing.map((o) => optionName(o, l.lang)).join(', ').toLowerCase()})`])
        : `${firstOpen.name} : ${firstOpen.state === 'soldOut' ? l.tr('En rupture de stock') : l.tr('Cette combinaison n’est pas disponible.')}`)
    : !p.variants.length ? l.tr('Ce produit n’est pas disponible pour le moment.')
    : missing.length ? l.tr('Choisissez : {0}', [missing.map((o) => optionName(o, l.lang)).join(', ').toLowerCase()])
      : !variant ? l.tr('Cette combinaison n’est pas disponible.')
        : soldOut ? l.tr('En rupture de stock') : null
  // Labels of the full-screen photo viewer, in the buyer's language.
  const viewerLabels: LightboxLabels = {
    close: l.tr('Fermer'), prev: l.tr('Photo précédente'), next: l.tr('Photo suivante'), zoomIn: l.tr('Zoomer'), zoomOut: l.tr('Dézoomer'),
    photo: l.tr('Photo {0} sur {1}'),
  }

  // Meta / TikTok pixels (no-op unless the merchant's pixels are loaded on this page): one ViewContent per product shown.
  useEffect(() => {
    const params = { ...productEvent([p.id], priceOf(p).price), content_name: p.name }
    track('ViewContent', params)
    ttTrack('ViewContent', tiktokProps(params))
  }, [p])

  const addToCart = (openCart = false) => {
    if (!cart) return
    if (!canBuy) return showMissing()
    const [line] = orderSummary
    const ok = cart.add({
      ...(pack ? { variantId: packLineKey(p.id, choice.choices), pack: { id: p.id, choices: choice.choices } } : { variantId: variant!.id }),
      productId: p.id, productSlug: p.slug, name: p.name, variantLabel: line.variant,
      unitPrice: unit, image: line.image, quantity: qty, offers: p.bundle_offers ?? [],
    })
    if (ok && openCart) cart.setOpen(true)
    else addedToast(l, ok, p.name, () => cart.setOpen(true))
    if (ok) {
      const params = { ...productEvent([p.id], total, qty), content_name: p.name }
      track('AddToCart', params)
      ttTrack('AddToCart', tiktokProps(params))
    }
  }

  /** Pack: outlines what is still to choose and brings the first one on screen. */
  const showMissing = () => {
    if (!pack || blocked || !firstOpen) return
    setAsked(true)
    document.getElementById(packArticleId(firstOpen.article.key))?.scrollIntoView({ behavior: 'smooth', block: 'center' })
  }
  const onIncomplete = pack && !blocked ? showMissing : undefined
  const openBuyNow = () => { if (canBuy) setBuyNow((b) => ({ open: true, n: b.n + 1 })); else showMissing() }
  useEffect(() => {
    if (buyNow.n) document.getElementById('acheter')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
  }, [buyNow.n])

  // ─── Pieces ────────────────────────────────────────────────────────────────
  const photos = (
    // The choices of a pack are taller than its photos: on a computer the photos stay in view beside them.
    <div className={pack ? 'sf-stay' : undefined}>
      {editing && !images.length
        ? <EditSlot k="product:photos" label="Ajoutez vos photos" icon={<PhotoSlotIcon />} style={{ width: '100%', aspectRatio: '1 / 1', flexDirection: 'column', gap: 10, fontSize: 15 }} />
        : <ZoomPhoto l={l} src={mainImage} alt={p.name} onOpen={openMain} />}
      {editing && images.length > 0 && images.length < 10 && <div style={{ marginTop: 8 }}><EditSlot k="product:photos" label="Ajouter des photos" /></div>}
      {images.length > 1 && (
        <div style={{ display: 'flex', gap: 8, margin: '6px -4px -4px', padding: 4, overflowX: 'auto' }}>
          {images.map((u, i) => (
            <button key={u} type="button" onClick={() => setPicked(u)} aria-label={l.tr('Photo {0}', [i + 1])} aria-pressed={u === mainImage}
              style={{ width: 68, flexShrink: 0, padding: 0, border: 'none', background: 'none', cursor: 'pointer', borderRadius: l.t.imgRadius, outline: u === mainImage ? `2px solid ${l.s.accentUi}` : 'none', outlineOffset: 2 }}>
              <Img l={l} src={u} photo="thumb" />
            </button>
          ))}
        </div>
      )}
    </div>
  )

  const title = (
    <>
      <h1 style={{ fontSize: l.theme === 'impact' ? 30 : 26, fontWeight: l.theme === 'elegance' ? 400 : 800, lineHeight: 1.2, margin: '0 0 10px', textTransform: l.theme === 'impact' ? 'uppercase' : 'none', fontStyle: l.theme === 'elegance' ? 'italic' : 'normal' }}><EditText k="product.name" value={p.name} placeholder="Nom du produit" max={120} /></h1>
      {(reviews?.length ?? 0) > 0 && <div style={{ margin: '-2px 0 10px' }}><RatingLine rating={p.rating} href="#avis" /></div>}
      {editing
        ? <div style={{ marginBottom: 14, display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <span style={{ fontSize: 22, fontWeight: 800, color: l.s.accent }}><EditText k="product.price" value={p.price > 0 ? String(p.price) : ''} placeholder="Prix" max={9} /> DH</span>
            {p.compare_at_price ? <s style={{ opacity: 0.7 }}>{l.money(p.compare_at_price)}</s> : <EditSlot k="product:compare" label="Prix barré" />}
          </div>
        : <div style={{ marginBottom: 14 }}><Price l={l} v={priceView(p, variant?.price)} size={22} /></div>}
      {saving && <PackSaving l={l} amount={saving.amount} />}
      <DeliveryBadge l={l} p={p} />
      <Countdown l={l} endsAt={p.countdown_ends_at} />
    </>
  )

  const chooseOption = (d: { name: string; values: string[] }, value: string) => {
    const v = optionValue(d.values, value)
    if (!v) return
    setChosen((x) => ({ ...x, [d.name]: v }))
    setPicked(null)
    if (isColorOption(d.name)) setColorPicked(true)
  }
  const chooser = (
    <div style={{ display: 'grid', gap: 16 }}>
      {pack && articles.length > 0 && (
        <PackChooser l={l} pack={pack} choice={choice} picks={picks} asked={asked}
          onPick={(key, option, value) => setPicks((x) => ({ ...x, [key]: { ...x[key], [option]: value } }))}
          onZoom={(list, start) => setViewer({ list, at: 0, start })} />
      )}
      {defs.map((d) => {
        const color = isColorOption(d.name)
        const text = (v: string) => (isSizeOption(d.name) ? sizeText(v, l.lang) : v)
        return (
          <fieldset key={d.name} style={{ border: 'none', padding: 0, margin: 0 }}>
            <legend style={{ fontWeight: 700, fontSize: 14, marginBottom: 8, padding: 0, width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
              <span>{optionName(d.name, l.lang)}{chosen[d.name] ? ` : ${text(chosen[d.name])}` : ''}</span>
              {guideTable && guideTable.sizeLabel === d.name && <SizeGuideLink l={l} data={guideTable} article={{ name: p.name, image: mainImage }} sizes={d.values} onPick={(v) => chooseOption(d, v)} />}
            </legend>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              {d.values.map((v) => {
                const sel = chosen[d.name] === v
                const avail = valueAvailable(p, chosen, d.name, v)
                const sw = color ? swatchColors(d, v) : null
                return (
                  <button key={v} type="button" aria-pressed={sel} onClick={() => chooseOption(d, v)}
                    title={avail ? text(v) : l.tr('{0} (épuisé)', [text(v)])}
                    style={{
                      font: 'inherit', fontSize: 14, cursor: 'pointer', paddingBlock: color ? 6 : 8, paddingInlineStart: color ? 6 : 14, paddingInlineEnd: color ? 12 : 14, display: 'inline-flex', alignItems: 'center', gap: 8,
                      borderRadius: l.theme === 'elegance' ? 0 : Math.max(l.t.radius, 6), background: sel ? l.s.fill : 'transparent', color: sel ? l.s.onFill : 'inherit',
                      border: `1.5px solid ${sel ? l.s.fill : `${l.s.text}33`}`, opacity: avail ? 1 : 0.45, textDecoration: avail ? 'none' : 'line-through',
                    }}>
                    {color && <Swatch colors={sw} size={22} bg={sel ? l.s.fill : l.c.background} />}{text(v)}
                  </button>
                )
              })}
            </div>
            {guideTable && guideTable.sizeLabel === d.name && <SizeHint l={l} guide={guideTable.guide} sizes={d.values} chosen={chosen[d.name]} soldOut={soldOutGuideSizes} onPick={(v) => chooseOption(d, v)} />}
          </fieldset>
        )
      })}
      {editing && !pack && <ProductSlots p={p} hasGuide={!!sizeGuide} />}
      {(p.bundle_offers?.length ?? 0) > 0 && (
        <fieldset style={{ border: 'none', padding: 0, margin: 0 }}>
          <legend style={{ fontWeight: 700, fontSize: 14, marginBottom: 8 }}>{l.tr('Offres')}</legend>
          <div style={{ display: 'grid', gap: 8 }}>
            {[(p.bundle_offers ?? []).find((o) => o.qty === 1) ?? { qty: 1, price: unit }, ...(p.bundle_offers ?? []).filter((o) => o.qty > 1)].map((o) => {
              const sel = qty === o.qty
              const save = Math.round((unit * o.qty - o.price) * 100) / 100
              return (
                <button key={o.qty} type="button" aria-pressed={sel} onClick={() => setQty(o.qty)} style={{
                  font: 'inherit', cursor: 'pointer', textAlign: 'start', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, padding: '12px 14px',
                  borderRadius: Math.max(l.t.radius, 6), border: `2px solid ${sel ? l.s.accentUi : `${l.s.text}22`}`, background: sel ? l.c.secondary : 'transparent', color: sel ? l.s.textOnSecondary : 'inherit',
                }}>
                  <span><strong>{l.tn('{0} pièces', o.qty)}</strong>{o.qty > 1 && save > 0 && <span style={{ marginInlineStart: 8, fontSize: 13, color: sel ? l.s.accentOnSecondary : 'inherit', fontWeight: 700 }}>−{l.money(save)}</span>}</span>
                  <strong>{l.money(o.price)}</strong>
                </button>
              )
            })}
          </div>
        </fieldset>
      )}
      <div style={{ display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap' }}>
        <span style={{ fontWeight: 700, fontSize: 14 }}>{l.tr('Quantité')}</span>
        <Qty l={l} value={qty} onChange={(q) => setQty(Math.max(1, Math.min(ORDER_LIMITS.quantity, q)))} />
        <span style={{ marginInlineStart: 'auto', fontWeight: 800, fontSize: 18 }}>{l.money(total)}</span>
      </div>
      {status && <div role="status" style={{ fontSize: 14, fontWeight: 600, color: soldOut || (pack ? blocked : !p.variants.length) ? '#dc2626' : 'inherit', opacity: soldOut ? 1 : 0.8 }}>{status}</div>}
    </div>
  )

  // Boutique: « Commander maintenant » is the main button; the cart stays one tap away (outlined).
  const cartButton = withCart && (
    <button type="button" {...(!landing && !formOpen && { [CTA_ATTR]: '' })} onClick={() => addToCart()} disabled={blocked} style={ghostBtnStyle(l, { width: '100%' })}>
      <ShoppingBag size={18} /> {l.tr('Ajouter au panier')}
    </button>
  )
  const buyNowButton = (
    <button type="button" {...{ [CTA_ATTR]: '' }} onClick={openBuyNow} disabled={blocked} aria-expanded={buyNow.open && canBuy} aria-controls="acheter" style={btnStyle(l, { width: '100%' })}>
      <Banknote size={18} /> {l.tr('Commander maintenant')}
    </button>
  )
  const buyNowForm = buyNow.open && canBuy && (
    <div id="acheter" style={{ padding: 16, borderRadius: Math.max(l.t.radius, 6), background: l.c.secondary, color: l.s.textOnSecondary, scrollMarginTop: 90 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginBottom: 12 }}>
        <strong style={{ fontSize: 16 }}>{l.tr('Commander — paiement à la livraison')}</strong>
        <button type="button" onClick={() => setBuyNow((b) => ({ ...b, open: false }))} aria-label={l.tr('Fermer le formulaire')}
          style={{ background: 'none', border: 'none', color: 'inherit', cursor: 'pointer', display: 'grid', placeItems: 'center', padding: 4 }}><X size={18} /></button>
      </div>
      <OrderForm l={l} preview={preview} lines={orderLines} total={total} contentIds={[p.id]}
        summary={orderSummary} onIncomplete={onIncomplete} />
    </div>
  )

  // « Conversion »: the same COD form, always open (no close button); while the options are incomplete or the
  // variant is sold out, the form shows what is missing (as the landing's form does) and the status line says why.
  const openForm = formOpen && (
    <div id="acheter" {...{ [CTA_ATTR]: '' }} style={{ padding: 16, borderRadius: Math.max(l.t.radius, 6), background: l.c.secondary, color: l.s.textOnSecondary, scrollMarginTop: 90 }}>
      <strong style={{ display: 'block', fontSize: 17, marginBottom: 12 }}>{l.tr('Commander — paiement à la livraison')}</strong>
      <OrderForm l={l} preview={preview} lines={orderLines} total={total} contentIds={[p.id]}
        summary={orderSummary} onIncomplete={onIncomplete} />
    </div>
  )

  // Rich description (Lot C) when the merchant wrote one; otherwise the plain text exactly as before.
  const hasDescription = !!p.description?.trim() || !!p.description_doc
  const description = hasDescription
    ? <RichDescription doc={p.description_doc} text={p.description} />
    : editing && <EditSlot k="product:description" label="Ajouter une description" style={{ width: '100%', minHeight: 72 }} />

  // ─── Blocks ────────────────────────────────────────────────────────────────
  const render = (b: PageBlock) => {
    switch (b) {
      case 'product':
        if (landing && on.has('hero')) return <LandingHero key={b} l={l} p={p} chosenPrice={variant?.price} image={mainImage} hasReviews={(reviews?.length ?? 0) > 0} onZoom={openMain} />
        return (
          <Block key={b} l={l} id="produit">
            <div className="sf-product">
              {photos}
              <div style={{ display: 'grid', gap: 18 }}>
                <div>{title}</div>
                {!landing && chooser}
                {!landing && !formOpen && <div style={{ display: 'grid', gap: 10 }}>{buyNowButton}{cartButton}{buyNowForm}<BuyBoxTrust l={l} lines={trustLines} /></div>}
                {formOpen && <div style={{ display: 'grid', gap: 10 }}>{openForm}<BuyBoxTrust l={l} lines={trustLines} />{cartButton}</div>}
                {landing && <a href="#commander" {...{ [CTA_ATTR]: '' }} data-sf-btn="" style={btnStyle(l, { width: '100%' })}>{l.tr('Commander — paiement à la livraison')}</a>}
                {description}
                {p.reference && <div style={{ fontSize: 13, opacity: 0.6 }}>{l.tr('Réf. {0}', [p.reference])}</div>}
              </div>
            </div>
          </Block>
        )
      // Same photo rule as the product photos, without the variant photo (as before).
      case 'gallery': {
        const list = galleryFor(p.images, colorDef, chosenColor)
        return <Gallery key={b} l={l} images={list} onOpen={(i, start) => setViewer({ list: list.slice(0, 10), at: i, start })} />
      }
      case 'order':
        return (
          <Block key={b} l={l} id="commander" tinted narrow title={l.tr('Commander')}>
            {landing && on.has('hero') && description && <div style={{ marginBottom: 20 }}>{description}</div>}
            <div style={{ display: 'grid', gap: 18 }}>
              {chooser}
              {cartButton}
              <OrderForm l={l} preview={preview} lines={orderLines} total={total} contentIds={[p.id]}
                summary={orderSummary} onIncomplete={onIncomplete} />
              <BuyBoxTrust l={l} lines={trustLines} />
            </div>
          </Block>
        )
      case 'size_guide': {
        // The guide is beside the sizes, in one place only: of this product, or of each article of a pack.
        if (guideTable || pack) return null
        const sizes = sizeOptions(p).map((d) => ({ name: d.name, values: d.values.map((v) => ({ value: v, available: valueAvailable(p, {}, d.name, v) })) }))
        return <SizeGuide key={b} l={l} sizes={sizes} />
      }
      case 'how_to_use': return <HowToUse key={b} l={l} />
      case 'product_reviews': return <ProductReviews key={b} l={l} rating={p.rating} reviews={reviews} />
      case 'benefits': return <Benefits key={b} l={l} />
      case 'how_it_works': return <HowItWorks key={b} l={l} />
      case 'delivery': return <Delivery key={b} l={l} />
      case 'trust': return <Trust key={b} l={l} />
      case 'faq': return <Faq key={b} l={l} />
      case 'related': return <ProductRow key={b} l={l} id="similaires" title={l.tr('Vous aimerez aussi')} products={related ?? []} />
      case 'footer': return <Footer key={b} l={l} />
      default: return null
    }
  }
  // Mobile order bar. Landing / both: to the COD form. Boutique: opens this product's COD form (« Commander
  // maintenant ») once the options are chosen; before that, back to the options.
  const scrollTo = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  const orderFromBar = () => {
    if (landing) return scrollTo('commander')
    if (pack && !canBuy && !blocked) return showMissing()
    if (formOpen) return scrollTo(canBuy ? 'acheter' : 'produit')
    if (canBuy) return openBuyNow()
    scrollTo('produit')
  }
  const barDisabled = pack ? blocked : !p.variants.length || soldOut
  return (
    <>
      {blocks.map(render)}
      {viewer && <Lightbox images={viewer.list} start={viewer.at} from={viewer.start} alt={p.name} accent={l.s.accentUi} labels={viewerLabels} dir={l.dir} onClose={() => setViewer(null)} />}
      <StickyOrderBar l={l} price={priceView(p, variant?.price)} onOrder={orderFromBar} disabled={barDisabled} suspended={!!cart?.open || (!landing && buyNow.open)} />
    </>
  )
}

/** The big product photo: still until the buyer clicks / taps it or puts two fingers on it (ZoomButton → Lightbox). */
function ZoomPhoto({ l, src, alt, onOpen }: { l: Look; src: string | null; alt: string; onOpen: (start: ZoomStart) => void }) {
  if (!src) return <Img l={l} src={src} photo="main" alt={alt} />
  return (
    <ZoomButton label={l.tr('Agrandir la photo : {0}', [alt])} radius={l.t.imgRadius} onOpen={onOpen}>
      <Img l={l} src={src} photo="main" alt={alt} priority />
      <span className="sf-zoom-hint" aria-hidden><Expand size={16} /></span>
    </ZoomButton>
  )
}

/** Editor only: what the product still lacks, as « + » boxes (sizes, colours, size guide, quantity offer). */
function ProductSlots({ p, hasGuide }: { p: PublicProduct; hasGuide: boolean }) {
  const defs = (p.option_defs ?? []).filter((d) => d.values.length > 0)
  const sizes = defs.some((d) => isSizeOption(d.name)), colors = defs.some((d) => isColorOption(d.name))
  return (
    <div data-edit-ui="" style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
      {!sizes && <EditSlot k="product:sizes" label="Tailles" />}
      {!colors && <EditSlot k="product:colors" label="Couleurs" />}
      {sizes && !hasGuide && <EditSlot k="product:guide" label="Guide des tailles" />}
      {!(p.bundle_offers?.length) && <EditSlot k="product:offers" label="Offre 2 pièces" />}
      <EditSlot k="product:options" label="Autre option" />
    </div>
  )
}

/** Landing hero band (theme look of the wizard preview): name, price, photo, « Commander ». */
function LandingHero({ l, p, chosenPrice, image, hasReviews, onZoom }: { l: Look; p: PublicProduct; chosenPrice?: number; image: string | null; hasReviews: boolean; onZoom: (start: ZoomStart) => void }) {
  const { c, s, t, theme } = l
  const bg = theme === 'impact' ? c.primary : theme === 'essentiel' ? c.secondary : c.background
  const fg = theme === 'impact' ? s.onPrimary : theme === 'essentiel' ? s.textOnSecondary : s.text
  const saving = p.pack && packSaving(p.price, p.pack.separate)
  const editing = useStoreEdit() !== null
  return (
    <section id="produit" style={{ background: bg, color: fg }}>
      <div className="sf-wrap sf-product" style={{ padding: t.heroPad, alignItems: 'center' }}>
        {image || !editing ? <ZoomPhoto l={l} src={image} alt={p.name} onOpen={onZoom} /> : <EditSlot k="product:photos" label="Ajoutez vos photos" icon={<PhotoSlotIcon />} style={{ width: '100%', aspectRatio: '1 / 1', flexDirection: 'column', gap: 10, fontSize: 15 }} />}
        <div style={{ textAlign: theme === 'essentiel' ? 'start' : 'center' }}>
          <h1 style={{
            fontSize: `clamp(${Math.round(t.h1 * 0.7)}px, 5vw, ${t.h1}px)`, fontWeight: theme === 'elegance' ? 400 : 900, lineHeight: 1.1, margin: '0 0 14px',
            fontStyle: theme === 'elegance' ? 'italic' : 'normal', textTransform: theme === 'impact' ? 'uppercase' : 'none',
          }}><EditText k="product.name" value={p.name} placeholder="Nom du produit" max={120} /></h1>
          {hasReviews && <div style={{ margin: '-4px 0 12px' }}><RatingLine rating={p.rating} size={15} href="#avis" /></div>}
          <div style={{ marginBottom: 12 }}><Price l={l} v={priceView(p, chosenPrice)} size={26} fg={fg} /></div>
          {saving && <PackSaving l={l} amount={saving.amount} color={fg} />}
          <DeliveryBadge l={l} p={p} color={fg} />
          <div style={{ marginBottom: 20 }}><Countdown l={l} endsAt={p.countdown_ends_at} color={fg} /></div>
          <a href="#commander" {...{ [CTA_ATTR]: '' }} data-sf-btn="" style={btnStyle(l)}>{l.tr('Commander — paiement à la livraison')}</a>
        </div>
      </div>
    </section>
  )
}

/** Short true lines under the order buttons (lib/store-buybox.ts); a link goes to where the page has the full text. */
function BuyBoxTrust({ l, lines }: { l: Look; lines: BuyBoxLine[] }) {
  const icon = { cod: Banknote, delivery: Truck, returns: RotateCcw }
  // Ours (cash on delivery, « see the conditions ») in the buyer's language; the merchant's own first lines as written.
  const lineText = (x: BuyBoxLine) => (x.kind === 'cod' || (x.kind === 'returns' && x.href) ? l.tr(x.text) : x.text)
  return (
    <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 7, fontSize: 13.5 }}>
      {lines.map((x) => {
        const Icon = icon[x.kind]
        return (
          <li key={x.kind} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Icon size={16} strokeWidth={1.8} style={{ flexShrink: 0, color: l.s.accent }} aria-hidden />
            {x.href ? <a href={x.href} style={{ color: 'inherit', textDecoration: 'underline', textUnderlineOffset: 3 }}>{lineText(x)}</a> : <span>{lineText(x)}</span>}
          </li>
        )
      })}
    </ul>
  )
}

/** What the pack saves over its articles bought one by one: the real difference, never a number typed by the merchant. */
function PackSaving({ l, amount, color }: { l: Look; amount: number; color?: string }) {
  return <div style={{ margin: '-6px 0 12px', fontWeight: 700, fontSize: 14, color: color ?? l.s.accent }}>{l.tr('Vous économisez {0} avec ce pack', [l.money(amount)])}</div>
}

/** « Livraison gratuite » / « Livraison incluse » under the price, when the product has it (never a fee: it depends on the city). */
function DeliveryBadge({ l, p, color }: { l: Look; p: PublicProduct; color?: string }) {
  const badge = deliveryBadge(p)
  if (!badge) return null
  const text = l.tr(badge)
  return (
    <div style={{ margin: '-6px 0 12px' }}>
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7, fontWeight: 600, fontSize: 14, color: color ?? l.s.accent }}><Truck size={16} /> {text}</span>
    </div>
  )
}

/** Real end date set by the merchant, still in the future; nothing otherwise. Ticks after hydration only. */
function Countdown({ l, endsAt, color }: { l: Look; endsAt: string | null; color?: string }) {
  const [now, setNow] = useState<number | null>(null)
  useEffect(() => {
    if (!endsAt) return
    const tick = () => setNow(Date.now())
    tick()
    const id = setInterval(tick, 1000)
    return () => clearInterval(id)
  }, [endsAt])
  if (now === null) return null
  const left = countdownLeft(endsAt, now)
  if (left === null) return null
  const s = Math.floor(left / 1000)
  const d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60
  const pad = (n: number) => String(n).padStart(2, '0')
  return (
    <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontWeight: 700, fontSize: 15, color: color ?? l.s.accent }}>
      <Clock size={17} /> {l.tr('Offre valable encore {0}', [`${d > 0 ? `${l.tn('{0} j', d)} ` : ''}${pad(h)}:${pad(m)}:${pad(sec)}`])}
    </div>
  )
}
