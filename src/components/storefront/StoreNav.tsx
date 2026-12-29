'use client'
// The store's menu, as big stores show it: on a phone a ☰ button opens a side panel (Homme › T-shirts, Pantalons…),
// on a computer a row of categories under the header, each opening its sub-categories. Only categories with
// products (lib/store-nav.ts). A link goes to the home page's catalogue filtered on that category (?c=<id>); on the
// home page itself it filters at once, without a reload (NAV_EVENT).
import { useEffect, useRef, useState, type MouseEvent } from 'react'
import { usePathname } from 'next/navigation'
import { ChevronDown, ChevronRight, Menu, X } from 'lucide-react'
import { NAV_EVENT, categoryHref, type NavItem } from '@/lib/store-nav'
import StoreImg from './StoreImg'
import { LangSwitcher, homeHref, type Look } from './kit'
import type { StoreLang } from '@/lib/store-i18n'

/** On the home page: filter at once (no reload). Elsewhere: the link loads the home page on that category. */
function useGo(l: Look, done?: () => void) {
  const path = usePathname() ?? ''
  const onHome = path === (l.base || '/') || path === `${l.base}/` || (!l.base && path === '')
  return (id: string | null) => (e: MouseEvent) => {
    done?.()
    if (!onHome) return
    e.preventDefault()
    window.dispatchEvent(new CustomEvent(NAV_EVENT, { detail: id }))
    const url = id ? categoryHref(l.base, id) : `${homeHref(l)}#catalogue`
    try { window.history.replaceState(null, '', url) } catch { /* the filter still applies */ }
  }
}

/** ☰ on a phone (hidden on a computer by .sf-nav-burger): opens the side panel. */
export function NavBurger({ l, tree, fg, onLang }: { l: Look; tree: NavItem[]; fg: string; onLang?: (lang: StoreLang) => void }) {
  const [open, setOpen] = useState(false)
  if (!tree.length) return null
  return (
    <>
      <button type="button" className="sf-nav-burger" onClick={() => setOpen(true)} aria-label={l.tr('Menu')} aria-expanded={open}
        style={{ width: 40, height: 40, borderRadius: 999, border: 'none', background: 'transparent', color: fg, cursor: 'pointer', placeItems: 'center', flexShrink: 0, padding: 0 }}>
        <Menu size={22} />
      </button>
      {open && <NavDrawer l={l} tree={tree} onClose={() => setOpen(false)} onLang={onLang} />}
    </>
  )
}

function NavDrawer({ l, tree, onClose, onLang }: { l: Look; tree: NavItem[]; onClose: () => void; onLang?: (lang: StoreLang) => void }) {
  const go = useGo(l, onClose)
  const [opened, setOpened] = useState<string | null>(tree.length === 1 ? tree[0].id : null)
  const panel = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const before = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    panel.current?.focus()
    return () => { document.body.style.overflow = before; window.removeEventListener('keydown', onKey) }
  }, [onClose])
  const row = { display: 'flex', alignItems: 'center', gap: 12, width: '100%', padding: '13px 4px', border: 'none', background: 'none', color: 'inherit', font: 'inherit', fontSize: 16, textDecoration: 'none', cursor: 'pointer', textAlign: 'start' } as const
  return (
    <div role="dialog" aria-modal="true" aria-label={l.tr('Menu')} style={{ position: 'fixed', inset: 0, zIndex: 60 }}>
      <div onClick={onClose} className="sf-fade" style={{ position: 'absolute', inset: 0, background: 'rgba(0,0,0,.45)' }} />
      <div ref={panel} tabIndex={-1} className="sf-slide-in" style={{
        position: 'absolute', top: 0, bottom: 0, insetInlineStart: 0, width: 'min(86vw, 360px)', background: l.c.background, color: l.s.text,
        display: 'flex', flexDirection: 'column', boxShadow: '0 0 40px rgba(0,0,0,.25)', outline: 'none',
      }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '14px 18px', borderBottom: `1px solid ${l.s.text}14` }}>
          <span style={{ fontWeight: 800, fontSize: 17, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{l.store.name}</span>
          <button type="button" onClick={onClose} aria-label={l.tr('Fermer')} style={{ width: 40, height: 40, borderRadius: 999, border: 'none', background: l.c.secondary, color: l.s.textOnSecondary, display: 'grid', placeItems: 'center', cursor: 'pointer' }}><X size={20} /></button>
        </div>
        <nav aria-label={l.tr('Catégories')} style={{ overflowY: 'auto', padding: '6px 18px 24px' }}>
          <a href={`${homeHref(l)}#catalogue`} onClick={go(null)} style={{ ...row, fontWeight: 700 }}>{l.tr('Tous les produits')}</a>
          {tree.map((top) => {
            const isOpen = opened === top.id
            return (
              <div key={top.id} style={{ borderTop: `1px solid ${l.s.text}10` }}>
                {top.children.length ? (
                  <button type="button" onClick={() => setOpened(isOpen ? null : top.id)} aria-expanded={isOpen} style={{ ...row, fontWeight: 700 }}>
                    <NavThumb l={l} item={top} />
                    <span style={{ flex: 1 }}>{top.name}</span>
                    <ChevronDown size={18} style={{ transition: 'transform .2s ease', transform: isOpen ? 'rotate(180deg)' : 'none', opacity: 0.6 }} />
                  </button>
                ) : (
                  <a href={categoryHref(l.base, top.id)} onClick={go(top.id)} style={{ ...row, fontWeight: 700 }}>
                    <NavThumb l={l} item={top} />
                    <span style={{ flex: 1 }}>{top.name}</span>
                    <ChevronRight size={18} className="sf-flip" style={{ opacity: 0.45 }} />
                  </a>
                )}
                {isOpen && (
                  <div style={{ paddingInlineStart: 56, paddingBottom: 8 }}>
                    <a href={categoryHref(l.base, top.id)} onClick={go(top.id)} style={{ ...row, padding: '10px 0', fontSize: 15, fontWeight: 600, color: l.s.accentUi }}>{l.tr('Tout voir')}</a>
                    {top.children.map((k) => (
                      <a key={k.id} href={categoryHref(l.base, k.id)} onClick={go(k.id)} style={{ ...row, padding: '10px 0', fontSize: 15 }}>
                        <span style={{ flex: 1 }}>{k.name}</span>
                        <span style={{ fontSize: 12.5, opacity: 0.55 }}>{k.count}</span>
                      </a>
                    ))}
                  </div>
                )}
              </div>
            )
          })}
        </nav>
        {onLang && (
          <div style={{ marginTop: 'auto', padding: '14px 18px calc(14px + env(safe-area-inset-bottom))', borderTop: `1px solid ${l.s.text}14`, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
            <span style={{ fontSize: 14, opacity: 0.7 }}>{l.tr('Langue')}</span>
            <LangSwitcher l={l} fg={l.s.text} bg={l.c.background} onChange={onLang} />
          </div>
        )}
      </div>
    </div>
  )
}

function NavThumb({ l, item }: { l: Look; item: NavItem }) {
  return (
    <span aria-hidden style={{ width: 44, height: 44, borderRadius: l.theme === 'elegance' ? 2 : 12, overflow: 'hidden', flexShrink: 0, background: l.c.secondary, color: l.s.textOnSecondary, display: 'grid', placeItems: 'center', fontWeight: 800 }}>
      {item.image ? <StoreImg src={item.image} spot="thumb" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : item.name.charAt(0).toUpperCase()}
    </span>
  )
}

/**
 * The row of categories under the header on a computer (hidden on a phone by .sf-nav-desk). A category with
 * sub-categories opens a panel on hover, click or keyboard focus: its sub-categories and its photo.
 */
export function DesktopNav({ l, tree, fg, bg }: { l: Look; tree: NavItem[]; fg: string; bg: string }) {
  const go = useGo(l)
  const [open, setOpen] = useState<string | null>(null)
  const timer = useRef<number | null>(null)
  useEffect(() => () => { if (timer.current) window.clearTimeout(timer.current) }, [])
  if (!tree.length) return null
  const enter = (id: string) => { if (timer.current) window.clearTimeout(timer.current); setOpen(id) }
  const leave = () => { if (timer.current) window.clearTimeout(timer.current); timer.current = window.setTimeout(() => setOpen(null), 160) }
  const link = { color: 'inherit', textDecoration: 'none', font: 'inherit', textTransform: 'inherit', letterSpacing: 'inherit', fontSize: 14.5, fontWeight: 600, padding: '12px 2px', background: 'none', border: 'none', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 4, whiteSpace: 'nowrap' } as const
  const upper = l.theme === 'elegance' && l.lang !== 'ar'
  return (
    <nav className="sf-nav-desk" aria-label={l.tr('Catégories')} style={{ borderTop: `1px solid ${fg}14`, background: bg, color: fg }}>
      <div className="sf-wrap" style={{ display: 'flex', alignItems: 'center', justifyContent: l.theme === 'elegance' ? 'center' : 'flex-start', gap: 28, position: 'relative', flexWrap: 'wrap', ...(upper && { letterSpacing: 1.2, textTransform: 'uppercase' }) }}>
        <a href={`${homeHref(l)}#catalogue`} onClick={go(null)} style={link}>{l.tr('Tous les produits')}</a>
        {tree.map((top) => (
          <div key={top.id} onMouseEnter={() => top.children.length && enter(top.id)} onMouseLeave={leave} style={{ position: 'relative' }}
            onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOpen(null) }}>
            {top.children.length ? (
              <button type="button" aria-expanded={open === top.id} onClick={() => setOpen(open === top.id ? null : top.id)} onKeyDown={(e) => { if (e.key === 'Escape') setOpen(null) }} style={link}>
                {top.name}<ChevronDown size={15} style={{ opacity: 0.6, transition: 'transform .2s ease', transform: open === top.id ? 'rotate(180deg)' : 'none' }} />
              </button>
            ) : (
              <a href={categoryHref(l.base, top.id)} onClick={go(top.id)} style={link}>{top.name}</a>
            )}
            {open === top.id && top.children.length > 0 && (
              <div className="sf-pop" style={{
                position: 'absolute', top: '100%', insetInlineStart: -18, zIndex: 35, minWidth: 420, display: 'flex', gap: 20, padding: 18,
                background: l.c.background, color: l.s.text, borderRadius: Math.max(l.t.radius, 8), boxShadow: '0 18px 48px rgba(0,0,0,.16)', border: `1px solid ${l.s.text}12`,
                textTransform: 'none', letterSpacing: 0,
              }}>
                <div style={{ display: 'grid', gap: 2, flex: 1, alignContent: 'start' }}>
                  <a href={categoryHref(l.base, top.id)} onClick={(e) => { setOpen(null); go(top.id)(e) }} style={{ ...link, padding: '8px 10px', fontWeight: 800, fontSize: 15 }}>{l.tr('Tout {0}', [top.name])}</a>
                  {top.children.map((k) => (
                    <a key={k.id} href={categoryHref(l.base, k.id)} onClick={(e) => { setOpen(null); go(k.id)(e) }} className="sf-pop-link" style={{ ...link, padding: '8px 10px', fontWeight: 500, justifyContent: 'space-between', borderRadius: 8 }}>
                      <span>{k.name}</span><span style={{ fontSize: 12.5, opacity: 0.5 }}>{k.count}</span>
                    </a>
                  ))}
                </div>
                {top.image && (
                  <a href={categoryHref(l.base, top.id)} onClick={(e) => { setOpen(null); go(top.id)(e) }} aria-hidden tabIndex={-1} style={{ width: 170, flexShrink: 0, display: 'block', position: 'relative', borderRadius: l.t.imgRadius, overflow: 'hidden' }}>
                    <StoreImg src={top.image} spot="card" style={{ width: '100%', height: '100%', minHeight: 190, objectFit: 'cover', display: 'block' }} />
                  </a>
                )}
              </div>
            )}
          </div>
        ))}
      </div>
    </nav>
  )
}
