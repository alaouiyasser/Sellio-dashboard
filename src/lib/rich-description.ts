// Rich product descriptions (Lot C): store_products.description_doc, a JSON block format, never HTML.
// Same format as the API (sellio/apps/api/src/modules/store-builder/rich-description.ts): change both together.
//
//   { v: 1, blocks: Block[] }
//   Block = { t: 'p' | 'h', c: Run[] } | { t: 'ul' | 'ol', items: Run[][] } | { t: 'img', url }
//   Run   = { s: string, b?: true }
//
// Safety: the store renders a doc with React elements only (RichDescription.tsx), never innerHTML, so markup in a
// text is shown as text. normalizeDoc() runs again at render: anything that is not one of the shapes above is
// dropped, and an image must be an https Supabase Storage URL of store-images.
//
// The editor (RichDescriptionEditor.tsx) is a contenteditable: its HTML goes through htmlToDoc(), a whitelist
// parser (no DOM needed, unit-tested with malicious HTML), and back through docToEditorHtml(), which escapes
// every text and attribute. Nothing the merchant pastes is ever kept as HTML.

export interface Run { s: string; b?: true }
export type Block =
  | { t: 'p' | 'h'; c: Run[] }
  | { t: 'ul' | 'ol'; items: Run[][] }
  | { t: 'img'; url: string }
export interface DescriptionDoc { v: 1; blocks: Block[] }

export const DOC_LIMITS = { blocks: 200, runs: 60, items: 50, run: 2000, text: 20_000, images: 20, plain: 5000 } as const

/** https://<project>.supabase.co/storage/v1/object/public/store-images/<tenant>/<file> (or a local Supabase). */
const IMAGE_RE = /^https?:\/\/[A-Za-z0-9.-]+(:\d+)?\/storage\/v1\/object\/public\/store-images\/[A-Za-z0-9-]+\/[A-Za-z0-9._-]+$/
export const isDescriptionImage = (u: unknown): u is string =>
  typeof u === 'string' && u.length <= 500 && IMAGE_RE.test(u) && !u.includes('..') && (u.startsWith('https://') || /^http:\/\/(127\.0\.0\.1|localhost)[:/]/.test(u))

const clean = (v: unknown, max: number) => String(v ?? '').replace(/[\u0000-\u001f\u007f]+/g, ' ').slice(0, max)

function runsOf(v: unknown, budget: { text: number }): Run[] {
  if (!Array.isArray(v)) return []
  const out: Run[] = []
  for (const r of v.slice(0, DOC_LIMITS.runs)) {
    if (!r || typeof r !== 'object') continue
    const s = clean((r as { s?: unknown }).s, DOC_LIMITS.run).slice(0, Math.max(0, budget.text))
    if (!s) continue
    budget.text -= s.length
    const bold = (r as { b?: unknown }).b === true
    const last = out[out.length - 1]
    if (last && !!last.b === bold) last.s += s
    else out.push(bold ? { s, b: true } : { s })
  }
  if (out.length) { out[0].s = out[0].s.replace(/^\s+/, ''); out[out.length - 1].s = out[out.length - 1].s.replace(/\s+$/, '') }
  return out.filter((r) => r.s.length > 0)
}

/** Any value → a safe doc, or null (nothing to show: the plain description is used). Never throws. */
export function normalizeDoc(v: unknown): DescriptionDoc | null {
  if (!v || typeof v !== 'object' || Array.isArray(v) || !Array.isArray((v as { blocks?: unknown }).blocks)) return null
  const budget = { text: DOC_LIMITS.text }
  let images = 0
  const blocks: Block[] = []
  for (const b of ((v as { blocks: unknown[] }).blocks).slice(0, DOC_LIMITS.blocks)) {
    if (!b || typeof b !== 'object') continue
    const t = (b as { t?: unknown }).t
    if (t === 'p' || t === 'h') {
      const c = runsOf((b as { c?: unknown }).c, budget)
      if (c.length) blocks.push({ t, c })
    } else if (t === 'ul' || t === 'ol') {
      const raw = (b as { items?: unknown }).items
      const items = (Array.isArray(raw) ? raw : []).slice(0, DOC_LIMITS.items).map((it) => runsOf(it, budget)).filter((it) => it.length)
      if (items.length) blocks.push({ t, items })
    } else if (t === 'img') {
      const url = (b as { url?: unknown }).url
      if (isDescriptionImage(url) && ++images <= DOC_LIMITS.images) blocks.push({ t: 'img', url })
    }
  }
  return blocks.length ? { v: 1, blocks } : null
}

const runsText = (c: Run[]) => c.map((r) => r.s).join('')

/** Plain-text version (same rule as the API): paragraphs, "- " / "1. " list items, at most 5000 chars. */
export function docToPlain(doc: DescriptionDoc | null): string {
  if (!doc) return ''
  return doc.blocks.map((b) => {
    if (b.t === 'p' || b.t === 'h') return runsText(b.c)
    if (b.t === 'ul') return b.items.map((it) => `- ${runsText(it)}`).join('\n')
    if (b.t === 'ol') return b.items.map((it, i) => `${i + 1}. ${runsText(it)}`).join('\n')
    return ''
  }).filter(Boolean).join('\n\n').trim().slice(0, DOC_LIMITS.plain)
}

/**
 * Plain text (an existing description, the AI draft) → doc: blank lines split paragraphs, lines starting with
 * "- ", "• " or "* " make a bulleted list, "1. " / "1) " a numbered one. Single new lines inside a paragraph
 * become separate paragraphs (the store showed them on their own line with pre-line).
 */
export function plainToDoc(text: string | null | undefined): DescriptionDoc | null {
  const lines = String(text ?? '').replace(/\r\n?/g, '\n').split('\n')
  const blocks: Block[] = []
  let list: { t: 'ul' | 'ol'; items: Run[][] } | null = null
  const flush = () => { if (list) blocks.push(list); list = null }
  for (const raw of lines) {
    const line = raw.trim()
    if (!line) { flush(); continue }
    const ul = /^[-•*]\s+(.*)$/.exec(line), ol = /^\d{1,2}[.)]\s+(.*)$/.exec(line)
    if (ul || ol) {
      const t = ul ? 'ul' : 'ol'
      if (!list || list.t !== t) { flush(); list = { t, items: [] } }
      list.items.push([{ s: (ul ?? ol)![1] }])
      continue
    }
    flush()
    blocks.push({ t: 'p', c: [{ s: line }] })
  }
  flush()
  return normalizeDoc({ v: 1, blocks })
}

// ─── Editor HTML ⇄ doc ───────────────────────────────────────────────────────

const ESC: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ESC[c])
const runsHtml = (c: Run[]) => c.map((r) => (r.b ? `<b>${esc(r.s)}</b>` : esc(r.s))).join('')

/** The doc as the editor's HTML. Every text and URL is escaped; only these tags are produced. */
export function docToEditorHtml(doc: DescriptionDoc | null): string {
  if (!doc) return '<p><br></p>'
  return doc.blocks.map((b) => {
    if (b.t === 'p') return `<p>${runsHtml(b.c)}</p>`
    if (b.t === 'h') return `<h3>${runsHtml(b.c)}</h3>`
    if (b.t === 'ul' || b.t === 'ol') return `<${b.t}>${b.items.map((it) => `<li>${runsHtml(it)}</li>`).join('')}</${b.t}>`
    return b.t === 'img' ? `<figure contenteditable="false"><img src="${esc(b.url)}" alt=""></figure>` : ''
  }).join('') || '<p><br></p>'
}

type Node = { tag: string; attrs: Record<string, string>; children: Node[] } | { text: string }

/** Content of these elements is dropped entirely (never shown as text either). */
const DROP = new Set(['script', 'style', 'iframe', 'object', 'embed', 'noscript', 'template', 'svg', 'math', 'head', 'title', 'textarea', 'select', 'button', 'form', 'video', 'audio', 'canvas'])
const VOID = new Set(['br', 'img', 'hr', 'input', 'meta', 'link', 'source', 'wbr', 'col', 'area', 'base', 'embed', 'param', 'track'])

function decode(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos|nbsp|#39);/gi, (_, e: string) => {
    const k = e.toLowerCase()
    if (k === 'amp') return '&'
    if (k === 'lt') return '<'
    if (k === 'gt') return '>'
    if (k === 'quot') return '"'
    if (k === 'apos' || k === '#39') return "'"
    if (k === 'nbsp') return ' '
    const n = k.startsWith('#x') ? parseInt(k.slice(2), 16) : parseInt(k.slice(1), 10)
    return Number.isFinite(n) && n > 31 && n < 0x110000 ? String.fromCodePoint(n) : ' '
  })
}

/** Tolerant HTML → tree (tags, attributes, text). Comments, doctypes and dropped elements are skipped. */
function parse(html: string): Node[] {
  const root: Node = { tag: '#root', attrs: {}, children: [] }
  const stack: Array<Extract<Node, { tag: string }>> = [root as Extract<Node, { tag: string }>]
  const re = /<!--[\s\S]*?(-->|$)|<![^>]*>|<\/?([a-zA-Z][a-zA-Z0-9-]*)((?:\s+[^\s"'>\/=]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'=<>`]+))?)*)\s*\/?>|([^<]+)|</g
  let dropUntil: string | null = null
  let m: RegExpExecArray | null
  while ((m = re.exec(html))) {
    const [full, , name, attrStr, text] = m
    const top = stack[stack.length - 1]
    if (dropUntil) {
      if (name && full.startsWith('</') && name.toLowerCase() === dropUntil) dropUntil = null
      continue
    }
    if (text !== undefined) { top.children.push({ text: decode(text) }); continue }
    if (!name) { if (full === '<') top.children.push({ text: '<' }); continue }
    const tag = name.toLowerCase()
    if (full.startsWith('</')) {
      const i = stack.map((n) => n.tag).lastIndexOf(tag)
      if (i > 0) stack.length = i
      continue
    }
    // Dropped with its content; a void one (<embed>) has no content to skip.
    if (DROP.has(tag)) { if (!full.endsWith('/>') && !VOID.has(tag)) dropUntil = tag; continue }
    const attrs: Record<string, string> = {}
    for (const a of (attrStr ?? '').matchAll(/([^\s"'>\/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g)) {
      attrs[a[1].toLowerCase()] = decode(a[2] ?? a[3] ?? a[4] ?? '')
    }
    const node = { tag, attrs, children: [] as Node[] }
    top.children.push(node)
    if (!VOID.has(tag) && !full.endsWith('/>')) stack.push(node)
  }
  return root.children
}

const BLOCK_TAGS = new Set(['p', 'div', 'section', 'article', 'header', 'footer', 'blockquote', 'pre', 'figure', 'figcaption', 'main', 'aside', 'nav', 'table', 'tr', 'td', 'th', 'tbody', 'thead'])
const HEADINGS = new Set(['h1', 'h2', 'h3', 'h4', 'h5', 'h6'])

/** Whether a style attribute says bold (pasted Word / Google Docs content uses <span style="font-weight:700">). */
const styleBold = (style: string | undefined) => !!style && /font-weight\s*:\s*(bold|[6-9]00)/i.test(style)
/** Bold inside this element: an explicit normal weight wins (Google Docs wraps everything in <b style="font-weight:normal">). */
function boldOf(tag: string, style: string | undefined, inherited: boolean): boolean {
  if (style && /font-weight\s*:\s*(normal|lighter|[1-5]00)\b/i.test(style)) return false
  return inherited || tag === 'b' || tag === 'strong' || styleBold(style)
}

/**
 * The editor's (or a paste's) HTML → doc, by whitelist: p / div → paragraph, h1-h6 → heading, ul / ol / li → list,
 * b / strong (or a bold style) → bold, img → image when it is a store-images URL, br → paragraph break.
 * Every other tag is unwrapped (its text kept), every attribute but img src is ignored, script / style / iframe… are
 * dropped with their content. The result goes through normalizeDoc().
 */
export function htmlToDoc(html: string): DescriptionDoc | null {
  const blocks: Block[] = []
  let cur: Run[] = []
  let curTag: 'p' | 'h' = 'p'
  const flush = () => { if (cur.some((r) => r.s.trim())) blocks.push({ t: curTag, c: cur }); cur = []; curTag = 'p' }
  const push = (s: string, bold: boolean, into: Run[]) => {
    const text = s.replace(/[\t\n\r ]+/g, ' ')
    if (text) into.push(bold ? { s: text, b: true } : { s: text })
  }
  const inline = (nodes: Node[], bold: boolean, into: Run[]) => {
    for (const n of nodes) {
      if ('text' in n) { push(n.text, bold, into); continue }
      if (n.tag === 'br') { push(' ', bold, into); continue }
      if (n.tag === 'img') continue
      inline(n.children, boldOf(n.tag, n.attrs.style, bold), into)
    }
  }
  const walk = (nodes: Node[], bold: boolean) => {
    for (const n of nodes) {
      if ('text' in n) { push(n.text, bold, cur); continue }
      const tag = n.tag
      if (tag === 'br') { flush(); continue }
      if (tag === 'img') { flush(); if (isDescriptionImage(n.attrs.src)) blocks.push({ t: 'img', url: n.attrs.src }); continue }
      if (HEADINGS.has(tag)) { flush(); curTag = 'h'; inline(n.children, false, cur); flush(); continue }
      if (tag === 'ul' || tag === 'ol') {
        flush()
        const items: Run[][] = []
        for (const li of n.children) {
          const runs: Run[] = []
          if ('text' in li) push(li.text, bold, runs)
          else inline(li.tag === 'li' ? li.children : [li], bold, runs)
          if (runs.some((r) => r.s.trim())) items.push(runs)
        }
        if (items.length) blocks.push({ t: tag, items })
        continue
      }
      if (BLOCK_TAGS.has(tag)) { flush(); walk(n.children, boldOf(tag, n.attrs.style, bold)); flush(); continue }
      walk(n.children, boldOf(tag, n.attrs.style, bold))
    }
  }
  walk(parse(String(html ?? '')), false)
  flush()
  return normalizeDoc({ v: 1, blocks })
}

/** Whether a doc needs the rich format (heading, list, image or bold); otherwise plain text is enough. */
export const docIsRich = (doc: DescriptionDoc | null) =>
  !!doc && doc.blocks.some((b) => b.t !== 'p' || b.c.some((r) => r.b))

/** A non-rich doc as the old textarea text: one line per paragraph (what the store showed with pre-line). */
export const docToTextarea = (doc: DescriptionDoc | null) =>
  doc ? doc.blocks.map((b) => (b.t === 'p' || b.t === 'h' ? runsText(b.c) : '')).filter(Boolean).join('\n').slice(0, DOC_LIMITS.plain) : ''
