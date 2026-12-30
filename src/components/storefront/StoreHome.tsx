'use client'
// Home page of a store. Boutique / both: hero, catalogue sections, then the generic ones, in the
// order of homeBlocks(). Landing: the first product's landing page (as in the wizard preview).
import { useEffect, useMemo, useState, type CSSProperties } from 'react'
import { LayoutGrid, Layers, Search, SlidersHorizontal, X } from 'lucide-react'
import {
  applyFilters, byMerchantOrder, enabledFilters, facetsFor, featuredProducts, homeBlocks, newArrivals, siteTypeOf,
  type FilterState, type PageBlock, type StorePageData,
} from '@/lib/storefront'
import { colorOptionOf, swatchColors } from '@/lib/store-colors'
import Swatch from './Swatch'
import { heroImageOf } from '@/lib/store-hero'
import {
  Banners, Benefits, Block, CategoryTiles, Delivery, Faq, Footer, Hero, HowItWorks, HowToUse, ProductCard, ProductRow,
  SizeGuide, Trust, ghostBtnStyle, lookOf, type Look,
} from './kit'
import ProductView from './ProductView'
import HeroSlider from './HeroSlider'
import { bannersOf } from '@/lib/store-banners'
import { HomeReviews } from './Reviews'
import { BLOCK_TITLES } from '@/lib/store-blocks'
import { useStoreLang } from './lang'
import { NAV_EVENT, categoryFromSearch, categorySections, navPath, navTree, type NavItem } from '@/lib/store-nav'
import StoreImg from './StoreImg'
import { SECTIONS } from '@/lib/store-api'
import { AddSection, EditText, EditZone, useStoreEdit } from './edit'

export default function StoreHome({ data, base }: { data: StorePageData; base: string }) {
  const { store, products, preview } = data
  const l = lookOf(store, base, useStoreLang().lang)
  if (siteTypeOf(store) === 'landing') {
    const first = byMerchantOrder(products)[0]
    if (!first) return <Empty l={l} text={l.tr('Le produit de cette page arrive bientôt.')} />
    return <ProductView store={store} product={first} base={base} preview={preview} reviews={data.firstProductReviews} />
  }
  return <BoutiqueHome data={data} l={l} />
}

function Empty({ l, text }: { l: Look; text: string }) {
  return <Block l={l}><div style={{ textAlign: 'center', padding: 40, opacity: 0.7, border: `1px dashed ${l.s.text}44`, borderRadius: l.t.radius }}>{text}</div></Block>
}

function BoutiqueHome({ data, l }: { data: StorePageData; l: Look }) {
  const { store, categories, products } = data
  const [f, setF] = useState<FilterState>({})
  const blocks = homeBlocks(store)
  const ordered = useMemo(() => byMerchantOrder(products), [products])
  // The menu's categories (only those with products): tiles, chips and banners use the same list.
  const tree = useMemo(() => navTree(categories, products), [categories, products])
  const filters = useMemo(() => enabledFilters(store), [store])
  const facets = useMemo(() => facetsFor(filters, products, categories), [filters, products, categories])
  const vehicleFacets = useMemo(() => facetsFor(['filter_vehicle'], products, categories).vehicle, [products, categories])
  const shown = useMemo(() => applyFilters(ordered, categories, f), [ordered, categories, f])
  const featured = useMemo(() => featuredProducts(ordered), [ordered])
  const fresh = useMemo(() => newArrivals(products), [products])
  const heroImage = heroImageOf(l.hero, ordered, store.logo_url)
  // The merchant's home banners take the place of the single hero photo; their buttons only lead to what the store shows.
  const slides = useMemo(() => bannersOf(store.banners), [store.banners])
  const liveCategoryIds = useMemo(() => new Set(tree.flatMap((t) => [t.id, ...t.children.map((k) => k.id)])), [tree])
  const liveSlugs = useMemo(() => new Set(products.map((p) => p.slug)), [products])
  // Without a hero photo, the first product grid holds the page's main images: its first 2 cards load first.
  const firstGrid = blocks.includes('hero') && (heroImage || slides.length) ? null : blocks.find((b) => b === 'featured' || b === 'new_arrivals' || b === 'catalog') ?? null
  const lead = (b: PageBlock) => (b === firstGrid ? 2 : 0)
  const editing = useStoreEdit() !== null

  const pickCategory = (id: string | null) => {
    setF((x) => ({ ...x, categoryId: id, packs: null }))
    document.getElementById('catalogue')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }
  // A menu link: ?c=<id> when the page opens from another page, the menu's event on this page.
  useEffect(() => {
    const first = categoryFromSearch(window.location.search, tree)
    // After the first paint (the page is server-rendered on « Tout »), then down to the catalogue.
    const frame = first ? window.requestAnimationFrame(() => {
      setF((x) => ({ ...x, categoryId: first }))
      document.getElementById('catalogue')?.scrollIntoView({ block: 'start' })
    }) : 0
    const onNav = (e: Event) => pickCategory(((e as CustomEvent).detail as string | null) ?? null)
    window.addEventListener(NAV_EVENT, onNav)
    return () => { window.cancelAnimationFrame(frame); window.removeEventListener(NAV_EVENT, onNav) }
  }, [tree])

  const render = (b: PageBlock) => {
    switch (b) {
      case 'hero': return slides.length ? <HeroSlider key={b} l={l} banners={slides} categoryIds={liveCategoryIds} productSlugs={liveSlugs} /> : <Hero key={b} l={l} image={heroImage} />
      case 'vehicle_search': return vehicleFacets ? <VehicleSearch key={b} l={l} facets={vehicleFacets} f={f} setF={setF} /> : null
      case 'categories': return (
        <div key={b}>
          <CategoryTiles l={l} tree={tree} selected={f.categoryId ?? null} onSelect={pickCategory} />
          <CategoryRows l={l} tree={tree} categories={categories} products={ordered} onSelect={pickCategory} />
        </div>
      )
      case 'featured': return <ProductRow key={b} l={l} id="selection" title={l.tr(BLOCK_TITLES.featured)} products={featured} priorityCount={lead(b)} />
      case 'new_arrivals': return <ProductRow key={b} l={l} id="nouveautes" title={l.tr(BLOCK_TITLES.new_arrivals)} products={fresh} priorityCount={lead(b)} />
      case 'catalog': return <Catalog key={b} l={l} data={data} f={f} setF={setF} facets={facets} shown={shown} tree={tree} priorityCount={lead(b)} />
      case 'banners': return <Banners key={b} l={l} tree={tree} categories={categories} onSelect={pickCategory} />
      case 'reviews': return <HomeReviews key={b} l={l} reviews={data.reviews} />
      case 'benefits': return <Benefits key={b} l={l} />
      case 'how_it_works': return <HowItWorks key={b} l={l} />
      case 'size_guide': return <SizeGuide key={b} l={l} />
      case 'how_to_use': return <HowToUse key={b} l={l} />
      case 'delivery': return <Delivery key={b} l={l} />
      case 'trust': return <Trust key={b} l={l} />
      case 'faq': return <Faq key={b} l={l} />
      case 'footer': return <Footer key={b} l={l} />
      default: return null
    }
  }
  if (!editing) return <>{blocks.map(render)}</>
  // The editor (components/store/studio): each block outlined with its name and « Masquer », « + Ajouter une section »
  // between them. The catalogue and the footer cannot be hidden (the catalogue is the shop itself).
  return (
    <>
      {blocks.map((b) => {
        const node = render(b)
        if (!node) return null
        const label = b === 'catalog' ? 'Catalogue' : SECTIONS.find((x) => x.id === b)?.label ?? b
        return (
          <div key={b}>
            <EditZone k={`section:${b}`} label={label} hide={b === 'catalog' || b === 'footer' ? undefined : b}>{node}</EditZone>
            {b !== 'footer' && <AddSection after={b} />}
          </div>
        )
      })}
    </>
  )
}

// ─── A row per category (as big stores show « Homme », « Femme »…) ─────────────

/**
 * Under the category tiles: the first products of each category, with « Voir tout » to its catalogue. Only when at
 * least 2 categories have 2 products or more (else it would repeat the catalogue).
 */
function CategoryRows({ l, tree, categories, products, onSelect }: {
  l: Look; tree: NavItem[]; categories: StorePageData['categories']; products: StorePageData['products']; onSelect: (id: string) => void
}) {
  const rows = tree.map((t) => {
    const ids = new Set([t.id, ...t.children.map((k) => k.id)])
    // A deeper level counts in its parent too (as navTree).
    for (const c of categories) if (c.parent_id && ids.has(c.parent_id)) ids.add(c.id)
    return { t, ps: products.filter((p) => p.category_id && ids.has(p.category_id)).slice(0, 4) }
  }).filter((r) => r.ps.length >= 2)
  if (rows.length < 2) return null
  return (
    <>
      {rows.map(({ t, ps }) => (
        <Block key={t.id} l={l} id={`categorie-${t.id}`} title={
          <span style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 12, width: '100%' }}>
            <span>{t.name}</span>
            <button type="button" onClick={() => onSelect(t.id)} style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer', font: 'inherit', fontSize: 14, fontWeight: 700, color: l.s.accentUi, textTransform: 'none', letterSpacing: 0, fontStyle: 'normal', whiteSpace: 'nowrap' }}>
              {l.tr('Tout voir')} <span className="sf-flip" aria-hidden style={{ display: 'inline-block' }}>›</span>
            </button>
          </span>
        }>
          <div className="sf-grid">{ps.map((p) => <ProductCard key={p.id} l={l} p={p} />)}</div>
        </Block>
      ))}
    </>
  )
}

// ─── Catalogue (filters + grid) ──────────────────────────────────────────────

type SetF = React.Dispatch<React.SetStateAction<FilterState>>

function Catalog({ l, data, f, setF, facets, shown, tree, priorityCount = 0 }: {
  l: Look; data: StorePageData; f: FilterState; setF: SetF; facets: ReturnType<typeof facetsFor>; shown: StorePageData['products']; tree: NavItem[]
  /** First cards that load first (no hero photo above). */
  priorityCount?: number
}) {
  const [open, setOpen] = useState(false)
  const active = Object.entries(f).filter(([k, v]) => k !== 'categoryId' && k !== 'query' && k !== 'packs' && v !== null && v !== undefined && v !== '').length
  const hasFacets = Object.keys(facets).length > 0
  // « Packs »: only when the store sells packs and other products.
  const hasPacks = data.products.some((p) => p.pack) && data.products.some((p) => !p.pack)
  // Selected: the « Principale » fill when it stands out from the page, else the text colour; label black or white.
  // Unselected: the text colour of the surface the chip sits on (page, or the « Secondaire » filter panel).
  const chip = (selected: boolean, onSecondary = false): CSSProperties => ({
    fontSize: 13, padding: '7px 12px', borderRadius: l.theme === 'elegance' ? 0 : 999, cursor: 'pointer', font: 'inherit',
    border: `1.5px solid ${selected ? l.s.fill : `${onSecondary ? l.s.textOnSecondary : l.s.text}33`}`, background: selected ? l.s.fill : 'transparent',
    color: selected ? l.s.onFill : onSecondary ? l.s.textOnSecondary : l.s.text, display: 'inline-flex', alignItems: 'center', gap: 6,
  })
  const path = navPath(tree, f.categoryId)
  // A main category with sub-categories, nothing searched or filtered: one section per sub-category, not a mixed grid.
  const grouped = path && !path.sub && path.top.children.length > 0 && !f.query?.trim() && !f.packs && active === 0 ? path.top : null
  const chips = (label: string, values: string[] | undefined, key: 'size' | 'color' | 'gender' | 'family' | 'brand') => values && (
    <fieldset style={{ border: 'none', padding: 0, margin: '0 0 14px' }}>
      <legend style={{ fontWeight: 700, fontSize: 14, marginBottom: 8 }}>{label}</legend>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
        {values.map((v) => {
          // The merchant's colour for this value on any product, else the dictionary, else neutral.
          const sw = key === 'color' ? swatchColors(data.products.map((p) => colorOptionOf(p.option_defs)).find((d) => d?.swatches?.[v]) ?? null, v) : null
          return (
            <button key={v} type="button" aria-pressed={f[key] === v} style={chip(f[key] === v, true)} onClick={() => setF((x) => ({ ...x, [key]: x[key] === v ? null : v }))}>
              {key === 'color' && <Swatch colors={sw} size={14} bg={f[key] === v ? l.s.fill : l.c.secondary} />}{v}
            </button>
          )
        })}
      </div>
    </fieldset>
  )

  return (
    <Block l={l} id="catalogue" title={path
      // In the editor the category's name is written right here (as on its tile and in the menu).
      ? (path.sub
        ? <><EditText k={`category:${path.top.id}`} value={path.top.name} max={60} /> <span style={{ opacity: 0.45, fontWeight: 400 }}>›</span> <EditText k={`category:${path.sub.id}`} value={path.sub.name} max={60} /></>
        : <EditText k={`category:${path.top.id}`} value={path.top.name} max={60} />)
      : l.tr('Nos produits')}>
      {data.products.length > 1 && (
        <div role="search" style={{ position: 'relative', marginBottom: 14 }}>
          <Search size={18} aria-hidden style={{ position: 'absolute', insetInlineStart: 14, top: '50%', transform: 'translateY(-50%)', opacity: 0.55, pointerEvents: 'none' }} />
          <input className="sf-input" type="text" inputMode="search" enterKeyHint="search" aria-label={l.tr('Rechercher un produit')} placeholder={l.tr('Rechercher un produit')}
            value={f.query ?? ''} maxLength={60} onChange={(e) => setF((x) => ({ ...x, query: e.target.value }))}
            style={{ paddingInlineStart: 42, paddingInlineEnd: f.query ? 42 : 14 }} />
          {f.query && (
            <button type="button" onClick={() => setF((x) => ({ ...x, query: null }))} aria-label={l.tr('Effacer la recherche')}
              style={{ position: 'absolute', insetInlineEnd: 6, top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', color: 'inherit', cursor: 'pointer', padding: 8, display: 'grid', placeItems: 'center' }}>
              <X size={16} />
            </button>
          )}
        </div>
      )}
      {(tree.length > 0 || hasFacets || hasPacks) && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: path?.top.children.length ? 12 : 18, alignItems: 'center' }}>
          {(tree.length > 0 || hasPacks) && <button type="button" style={chip(!f.categoryId && !f.packs)} onClick={() => setF((x) => ({ ...x, categoryId: null, packs: null }))}>{l.tr('Tout')}</button>}
          {hasPacks && <button type="button" style={chip(!!f.packs)} aria-pressed={!!f.packs} onClick={() => setF((x) => ({ ...x, packs: x.packs ? null : true }))}><Layers size={14} aria-hidden /> {l.tr('Packs')}</button>}
          {tree.map((c) => {
            const on = path?.top.id === c.id
            return <button key={c.id} type="button" style={chip(on)} aria-pressed={on} onClick={() => setF((x) => ({ ...x, categoryId: on && !path?.sub ? null : c.id }))}>{c.name}</button>
          })}
          {hasFacets && (
            <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} style={{ ...ghostBtnStyle(l, { padding: '7px 14px', fontSize: 13 }), marginInlineStart: 'auto' }}>
              <SlidersHorizontal size={15} /> {active ? l.tr('Filtres ({0})', [active]) : l.tr('Filtres')}
            </button>
          )}
        </div>
      )}
      {path && path.top.children.length > 0 && (
        // Sub-categories of the chosen category (Homme › T-shirts, Pantalons…): photo tiles to pick one.
        <SubCategoryTiles l={l} top={path.top} selected={path.sub?.id ?? null} onPick={(id) => setF((x) => ({ ...x, categoryId: id }))} />
      )}
      {open && hasFacets && (
        <div style={{ padding: 18, borderRadius: l.t.radius, background: l.c.secondary, color: l.s.textOnSecondary, marginBottom: 20 }}>
          {facets.price && (
            <label style={{ display: 'grid', gap: 6, fontWeight: 700, fontSize: 14, marginBottom: 14 }}>
              {l.tr('Prix maximum : {0}', [l.money(Math.round(f.priceMax ?? facets.price.max))])}
              <input type="range" min={facets.price.min} max={facets.price.max} step={1} value={f.priceMax ?? facets.price.max}
                onChange={(e) => setF((x) => ({ ...x, priceMax: Number(e.target.value) >= facets.price!.max ? null : Number(e.target.value) }))}
                style={{ accentColor: l.s.accentUi }} />
            </label>
          )}
          {chips(l.tr('Taille / pointure'), facets.size, 'size')}
          {chips(l.tr('Couleur'), facets.color, 'color')}
          {chips(l.tr('Homme / femme'), facets.gender, 'gender')}
          {chips(l.tr('Famille olfactive'), facets.family, 'family')}
          {chips(l.tr('Marque'), facets.brand, 'brand')}
          {facets.vehicle && <VehicleSelects l={l} facets={facets.vehicle} f={f} setF={setF} />}
          {active > 0 && <button type="button" onClick={() => setF((x) => ({ query: x.query, packs: x.packs }))} style={ghostBtnStyle(l, { padding: '7px 14px', fontSize: 13, color: l.s.textOnSecondary, border: `1.5px solid ${l.s.textOnSecondary}` })}><X size={14} /> {l.tr('Effacer les filtres')}</button>}
        </div>
      )}
      {shown.length > 0 && grouped ? (
        <GroupedCatalog l={l} top={grouped} categories={data.categories} products={shown} onPick={(id) => setF((x) => ({ ...x, categoryId: id }))} priorityCount={priorityCount} />
      ) : shown.length > 0 ? (
        <div className="sf-grid">{shown.map((p, i) => <ProductCard key={p.id} l={l} p={p} priority={i < priorityCount} />)}</div>
      ) : (
        <div style={{ textAlign: 'center', padding: 40, opacity: 0.7, border: `1px dashed ${l.s.text}44`, borderRadius: l.t.radius }}>
          {!data.products.length ? l.tr('Les produits arrivent bientôt.')
            : f.query?.trim() ? l.tr('Aucun produit ne correspond à « {0} ».', [f.query.trim()]) : l.tr('Aucun produit ne correspond à ces filtres.')}
        </div>
      )}
    </Block>
  )
}

// ─── Sub-categories of a chosen category (Dec 2026) ──────────────────────────

/** « Tout Homme », then one photo tile per sub-category (its photo, else one of its products), with its count. */
function SubCategoryTiles({ l, top, selected, onPick }: { l: Look; top: NavItem; selected: string | null; onPick: (id: string) => void }) {
  const r = l.theme === 'elegance' ? 0 : Math.max(10, Math.min(l.t.radius, 16))
  const tile = (): CSSProperties => ({
    flex: '0 0 auto', width: 104, padding: 0, background: 'none', border: 'none', cursor: 'pointer', font: 'inherit', color: l.s.text, textAlign: 'center',
  })
  const frame = (on: boolean): CSSProperties => ({
    width: 104, height: 104, borderRadius: r, overflow: 'hidden', background: l.c.secondary, display: 'grid', placeItems: 'center',
    outline: on ? `2.5px solid ${l.s.accentUi}` : `1px solid ${l.s.text}1f`, outlineOffset: on ? 2 : 0, transition: 'outline-color .15s',
  })
  const caption = (on: boolean): CSSProperties => ({ marginTop: 8, fontSize: 13.5, fontWeight: on ? 800 : 600, lineHeight: 1.25, overflow: 'hidden', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical' })
  return (
    <div role="group" aria-label={top.name} className="sf-subcats" style={{ display: 'flex', gap: 12, overflowX: 'auto', margin: '0 0 22px', padding: '5px 5px 6px', scrollbarWidth: 'none' }}>
      <button type="button" style={tile()} aria-pressed={!selected} onClick={() => onPick(top.id)}>
        <div style={{ ...frame(!selected), color: l.s.textOnSecondary }}><LayoutGrid size={30} aria-hidden /></div>
        <div style={caption(!selected)}>{l.tr('Tout {0}', [top.name])}</div>
        <div style={{ fontSize: 12, opacity: 0.6 }}>{top.count}</div>
      </button>
      {top.children.map((k) => {
        const on = selected === k.id
        return (
          <button key={k.id} type="button" style={tile()} aria-pressed={on} onClick={() => onPick(k.id)}>
            <div style={frame(on)}>
              {k.image
                ? <StoreImg src={k.image} alt="" spot="thumb" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                : <span style={{ fontSize: 30, fontWeight: 800, color: l.s.textOnSecondary }}>{k.name.slice(0, 1).toUpperCase()}</span>}
            </div>
            <div style={caption(on)}>{k.name}</div>
            <div style={{ fontSize: 12, opacity: 0.6 }}>{k.count}</div>
          </button>
        )
      })}
    </div>
  )
}

/** A main category opened: a section per sub-category (the merchant's order), its first products and « Tout voir ». */
function GroupedCatalog({ l, top, categories, products, onPick, priorityCount }: {
  l: Look; top: NavItem; categories: StorePageData['categories']; products: StorePageData['products']; onPick: (id: string) => void; priorityCount: number
}) {
  const { sections, own } = categorySections(top, categories, products)
  const all = own.length ? [...sections, { id: top.id, name: l.tr('Autres produits {0}', [top.name]), products: own }] : sections
  let n = 0
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 30 }}>
      {all.map((s) => {
        const ps = s.id === top.id ? s.products : s.products.slice(0, 4)
        const more = s.id !== top.id && s.products.length > ps.length
        return (
          <section key={s.id} aria-label={s.name}>
            <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 12, marginBottom: 12, borderBottom: `1px solid ${l.s.text}1a`, paddingBottom: 8 }}>
              <h3 style={{ margin: 0, fontSize: 18, fontWeight: 800 }}>{s.name} <span style={{ fontSize: 13, fontWeight: 500, opacity: 0.55 }}>{s.products.length}</span></h3>
              {s.id !== top.id && (
                <button type="button" onClick={() => onPick(s.id)} style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer', font: 'inherit', fontSize: 14, fontWeight: 700, color: l.s.accentUi, whiteSpace: 'nowrap' }}>
                  {more ? l.tr('Tout voir ({0})', [s.products.length]) : l.tr('Tout voir')} <span className="sf-flip" aria-hidden style={{ display: 'inline-block' }}>›</span>
                </button>
              )}
            </div>
            <div className="sf-grid">{ps.map((p) => <ProductCard key={p.id} l={l} p={p} priority={n++ < priorityCount} />)}</div>
          </section>
        )
      })}
    </div>
  )
}

// ─── Vehicle search (auto parts) ─────────────────────────────────────────────

type VehicleFacets = NonNullable<ReturnType<typeof facetsFor>['vehicle']>

function VehicleSelects({ l, facets, f, setF }: { l: Look; facets: VehicleFacets; f: FilterState; setF: SetF }) {
  const models = f.make ? facets.models[f.make] ?? [] : []
  const sel: CSSProperties = { padding: '12px 10px', font: 'inherit', fontSize: 15, borderRadius: Math.max(l.t.radius, 4), border: `1.5px solid ${l.s.text}33`, background: l.c.background, color: l.s.text, width: '100%' }
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: 8 }}>
      <select aria-label={l.tr('Marque::véhicule')} style={sel} value={f.make ?? ''} onChange={(e) => setF((x) => ({ ...x, make: e.target.value || null, model: null }))}>
        <option value="">{l.tr('Marque::véhicule')}</option>{facets.makes.map((m) => <option key={m} value={m}>{m}</option>)}
      </select>
      <select aria-label={l.tr('Modèle')} style={sel} value={f.model ?? ''} disabled={!f.make} onChange={(e) => setF((x) => ({ ...x, model: e.target.value || null }))}>
        <option value="">{l.tr('Modèle')}</option>{models.map((m) => <option key={m} value={m}>{m}</option>)}
      </select>
      <select aria-label={l.tr('Année')} style={sel} value={f.year ?? ''} disabled={!facets.years.length} onChange={(e) => setF((x) => ({ ...x, year: e.target.value ? Number(e.target.value) : null }))}>
        <option value="">{l.tr('Année')}</option>{facets.years.map((y) => <option key={y} value={y}>{y}</option>)}
      </select>
    </div>
  )
}

function VehicleSearch({ l, facets, f, setF }: { l: Look; facets: VehicleFacets; f: FilterState; setF: SetF }) {
  return (
    <Block l={l} id="vehicule">
      <div style={{ padding: 20, borderRadius: l.t.radius, background: l.c.secondary, color: l.s.textOnSecondary }}>
        <div style={{ fontWeight: 800, fontSize: 17, marginBottom: 12 }}>{l.tr('Trouvez la pièce de votre voiture')}</div>
        <VehicleSelects l={l} facets={facets} f={f} setF={setF} />
        {(f.make || f.model || f.year) && (
          <a href="#catalogue" style={{ display: 'inline-block', marginTop: 12, color: l.s.accentOnSecondary, fontWeight: 700 }}>{l.tr('Voir les pièces compatibles')}</a>
        )}
      </div>
    </Block>
  )
}
