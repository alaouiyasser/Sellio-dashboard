'use client'
// The store, live, beside the editor: the REAL store components (components/storefront) drawn inside an <iframe>, so the
// phone or computer width is the page's own width (its media queries follow it) while React keeps one tree with the
// editor (its state, its context). The frame copies the dashboard's style sheets (the store fonts, its CSS), keeps every
// link inside the editor (a product card opens that product in the editor) and never sends an order (preview).
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { tx } from '@/lib/i18n'

export type Device = 'phone' | 'pc'
/** Width of each device (CSS px); the computer page is drawn at 1280 and scaled down to fit. */
export const DEVICE_WIDTH: Record<Device, number> = { phone: 390, pc: 1280 }
const SKELETON = '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head><body style="margin:0"></body></html>'

export default function LiveFrame({ device, onLink, children, scrollKey }: {
  device: Device
  /** A link of the store was clicked: its address (« /products/<slug> », « #catalogue »…). */
  onLink: (href: string) => void
  children: ReactNode
  /** Changing it scrolls the page back to the top (another page of the store). */
  scrollKey?: string
}) {
  const frame = useRef<HTMLIFrameElement>(null)
  const box = useRef<HTMLDivElement>(null)
  const [mount, setMount] = useState<HTMLElement | null>(null)
  const [space, setSpace] = useState({ w: 0, h: 0 })
  const onLinkRef = useRef(onLink)
  useEffect(() => { onLinkRef.current = onLink })

  // The frame's document (srcDoc: an empty page), once loaded: the dashboard's style sheets (and those added later: lazy
  // CSS), then the store is drawn into its body.
  const cleanup = useRef<(() => void) | null>(null)
  useEffect(() => () => cleanup.current?.(), [])
  const setup = () => {
    const doc = frame.current?.contentDocument
    if (!doc?.body || doc.body.dataset.ready) return
    doc.body.dataset.ready = '1'
    // The root's classes hold the font variables (next/font); the dashboard's dark theme must not darken the store.
    doc.documentElement.className = document.documentElement.className.replace(/\bdark\b/g, '')
    const copy = (n: Node) => { if (n instanceof HTMLStyleElement || (n instanceof HTMLLinkElement && n.rel === 'stylesheet')) doc.head.appendChild(n.cloneNode(true)) }
    document.head.querySelectorAll('style, link[rel="stylesheet"]').forEach(copy)
    const watch = new MutationObserver((list) => list.forEach((m) => m.addedNodes.forEach(copy)))
    watch.observe(document.head, { childList: true })
    // Links stay in the editor; forms never leave (the store is a preview: orders are off anyway).
    const click = (e: MouseEvent) => {
      const t = e.target as Element | null
      const a = t?.closest?.('a[href]') as HTMLAnchorElement | null
      if (!a || t?.closest('[data-edit-ui]')) return
      e.preventDefault()
      const href = a.getAttribute('href') ?? ''
      if (href.startsWith('#')) doc.getElementById(href.slice(1))?.scrollIntoView({ behavior: 'smooth', block: 'start' })
      else onLinkRef.current(href)
    }
    const submit = (e: Event) => e.preventDefault()
    doc.addEventListener('click', click, true)
    doc.addEventListener('submit', submit, true)
    cleanup.current = () => { watch.disconnect(); doc.removeEventListener('click', click, true); doc.removeEventListener('submit', submit, true) }
    setMount(doc.body)
  }
  // Already loaded before React attached onLoad (fast cache): set up now.
  useEffect(() => { if (frame.current?.contentDocument?.readyState === 'complete') setup() })

  // The room the frame has (the computer page is scaled to it).
  useEffect(() => {
    const el = box.current
    if (!el) return
    const ro = new ResizeObserver(() => setSpace({ w: el.clientWidth, h: el.clientHeight }))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  useEffect(() => { frame.current?.contentWindow?.scrollTo({ top: 0 }) }, [scrollKey])

  const width = DEVICE_WIDTH[device]
  const phone = device === 'phone'
  // Phone: its real width, as tall as the room (minus the frame); computer: 1280 wide, scaled to the room's width.
  const scale = phone ? 1 : Math.min(1, Math.max(0.2, (space.w - 8) / width))
  // A phone screen too narrow for a phone drawn inside it: the store takes the whole width, without the phone's frame.
  const bare = phone && space.w > 0 && space.w < 460
  const phoneW = bare ? space.w : Math.min(width, Math.max(280, space.w - 24))
  const h = bare ? space.h : phone ? Math.max(480, space.h - 24) : Math.max(400, (space.h - 8) / scale)
  return (
    <div ref={box} style={{ position: 'relative', width: '100%', height: '100%', display: 'flex', justifyContent: 'center', alignItems: phone ? 'center' : 'flex-start', overflow: 'hidden' }}>
      <div style={bare
        ? { width: phoneW, height: h }
        : phone
        ? { width: phoneW + 20, height: h, borderRadius: 40, padding: 10, background: '#0f172a', boxShadow: '0 18px 50px rgba(15,23,42,.28)' }
        : { width: width * scale, height: h * scale, borderRadius: 12, overflow: 'hidden', boxShadow: '0 12px 36px rgba(15,23,42,.16)', background: '#fff' }}>
        <iframe ref={frame} data-live-frame title={tx('Votre boutique')} onLoad={setup} srcDoc={SKELETON} style={bare
          ? { width: phoneW, height: h, border: 0, background: '#fff', display: 'block' }
          : phone
          ? { width: phoneW, height: h - 20, border: 0, borderRadius: 30, background: '#fff', display: 'block' }
          : { width, height: h, border: 0, transform: `scale(${scale})`, transformOrigin: '0 0', display: 'block', background: '#fff' }} />
      </div>
      {mount && createPortal(children, mount)}
    </div>
  )
}
