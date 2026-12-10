// Contrast guard of the public store and the wizard preview (WCAG 2.x relative luminance and contrast ratio).
// A merchant may pick any colours (e.g. a white « Principale » on a white « Fond »): every place that writes
// text, a price, a badge or a button label in a store colour goes through these helpers, so the result is
// always readable. Rule:
//   - text / prices / links: the colour is kept if its contrast with its REAL background is >= 4.5,
//     else the store's text colour if that passes, else #111111 or #ffffff (whichever contrasts more);
//   - buttons, badges, icons, outlines: same with >= 3.0;
//   - a label on a filled colour (button, chip, badge): black or white, whichever contrasts more.
// No imports: tested with `node --test` (tests/store-contrast.test.mjs).

export const MIN_TEXT = 4.5
export const MIN_UI = 3
export const DARK = '#111111'
export const LIGHT = '#ffffff'

export interface StoreColors { primary: string; secondary: string; button: string; background: string; text: string }

/** "#abc" / "#aabbcc" (any case, # optional) → [r, g, b] 0-255, else null. */
export function parseHex(hex: string | null | undefined): [number, number, number] | null {
  const s = String(hex ?? '').trim().replace(/^#/, '')
  const full = /^[0-9a-f]{3}$/i.test(s) ? s.split('').map((x) => x + x).join('') : s
  if (!/^[0-9a-f]{6}$/i.test(full)) return null
  const n = parseInt(full, 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

const toHex = (rgb: [number, number, number]) => `#${rgb.map((v) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, '0')).join('')}`

/** WCAG relative luminance (0 = black, 1 = white). An unreadable colour counts as white (the default page). */
export function luminance(hex: string | null | undefined): number {
  const rgb = parseHex(hex) ?? [255, 255, 255]
  const [r, g, b] = rgb.map((v) => {
    const c = v / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

/** WCAG contrast ratio, 1 (same colour) to 21 (black on white). */
export function contrastRatio(a: string | null | undefined, b: string | null | undefined): number {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p)
  return (x + 0.05) / (y + 0.05)
}

/** Label colour on a filled background: #111111 or #ffffff, whichever contrasts more. */
export function onColor(bg: string | null | undefined): string {
  return contrastRatio(DARK, bg) >= contrastRatio(LIGHT, bg) ? DARK : LIGHT
}

/**
 * The colour to write `fg` with on `bg`: `fg` if it passes `min`, else `fallback` (the store's text colour) if
 * that passes, else #111111 / #ffffff.
 */
export function safeColor(fg: string | null | undefined, bg: string | null | undefined, fallback?: string | null, min: number = MIN_TEXT): string {
  if (parseHex(fg) && contrastRatio(fg, bg) >= min) return normalize(fg!)
  if (fallback && parseHex(fallback) && contrastRatio(fallback, bg) >= min) return normalize(fallback)
  return onColor(bg)
}

const normalize = (hex: string) => toHex(parseHex(hex)!)

/** `a` mixed with `b` (t = 0 → a, 1 → b). */
function mix(a: string, b: string, t: number): string {
  const x = parseHex(a) ?? [255, 255, 255], y = parseHex(b) ?? [255, 255, 255]
  return toHex([0, 1, 2].map((i) => x[i] + (y[i] - x[i]) * t) as [number, number, number])
}

/**
 * The closest colour to `fg` (same hue, darker or lighter) that reaches `min` on `bg`: used by the builder's
 * « Corriger automatiquement », so the merchant keeps their colour as much as possible.
 */
export function adjustToContrast(fg: string, bg: string, min: number = MIN_TEXT): string {
  if (parseHex(fg) && contrastRatio(fg, bg) >= min) return normalize(fg)
  const target = onColor(bg)
  for (let t = 0.05; t <= 1.0001; t += 0.05) {
    const c = mix(fg, target, t)
    if (contrastRatio(c, bg) >= min) return c
  }
  return target
}

// ─── The store's colours, resolved once per page (Look in components/storefront/kit.tsx) ──────────────

export interface SafeColors {
  /** Body text on the page background (the store's text colour, guarded). */
  text: string
  /** Body text on the « Secondaire » colour (tinted blocks, footer, filter panel). */
  textOnSecondary: string
  /** Prices, links, savings, countdown on the page background: « Principale » if readable, else the text colour. */
  accent: string
  /** Same on the « Secondaire » colour. */
  accentOnSecondary: string
  /** Icons, outlines and selected borders on the page background (3:1). */
  accentUi: string
  /** Label on a « Principale » fill (impact header / hero, selected chips, step numbers). */
  onPrimary: string
  /** Label on a « Boutons » fill. */
  onButton: string
  /** Label on a text-coloured fill (sold-out badge). */
  onText: string
  /** Discount badge fill (« Principale » when it stands out from the page, else the text colour) and its label. */
  badge: string
  onBadge: string
  /** Selected chip / option fill (same rule as the badge: « Principale » when it stands out, else the text colour). */
  fill: string
  onFill: string
  /** A button the same colour as the page needs an edge to be seen (null: none needed). */
  buttonEdge: string | null
}

export function resolveColors(c: StoreColors): SafeColors {
  const text = safeColor(c.text, c.background)
  const textOnSecondary = safeColor(c.text, c.secondary)
  const badge = contrastRatio(c.primary, c.background) >= MIN_UI ? normalize(c.primary) : text
  return {
    text,
    textOnSecondary,
    accent: safeColor(c.primary, c.background, text),
    accentOnSecondary: safeColor(c.primary, c.secondary, textOnSecondary),
    accentUi: safeColor(c.primary, c.background, text, MIN_UI),
    onPrimary: onColor(c.primary),
    onButton: onColor(c.button),
    onText: onColor(text),
    badge,
    onBadge: onColor(badge),
    fill: badge,
    onFill: onColor(badge),
    buttonEdge: contrastRatio(c.button, c.background) >= MIN_UI ? null : text,
  }
}

// ─── Builder: what would be hard to read, and the fix ────────────────────────────────────────────────

export type ContrastIssueId = 'text' | 'price' | 'secondary' | 'button'
export interface ContrastIssue {
  id: ContrastIssueId
  /** French message (the dashboard translates it with tx). */
  message: string
  ratio: number
  /** The colours to apply for « Corriger automatiquement ». */
  fix: Partial<StoreColors>
}

/**
 * The pairs that fail, in the order a merchant should fix them. The store still renders readable text (the
 * guard above): these warnings say what the merchant's own colour choice would have hidden.
 */
export function contrastIssues(c: StoreColors): ContrastIssue[] {
  const out: ContrastIssue[] = []
  const r = (a: string, b: string) => Math.round(contrastRatio(a, b) * 10) / 10
  if (contrastRatio(c.text, c.background) < MIN_TEXT)
    out.push({ id: 'text', message: 'Vos textes seront peu lisibles sur ce fond', ratio: r(c.text, c.background), fix: { text: adjustToContrast(c.text, c.background) } })
  const text = out.length ? out[0].fix.text! : c.text
  if (contrastRatio(c.primary, c.background) < MIN_TEXT)
    out.push({ id: 'price', message: 'Votre prix sera invisible sur ce fond', ratio: r(c.primary, c.background), fix: { primary: adjustToContrast(c.primary, c.background) } })
  if (contrastRatio(text, c.secondary) < MIN_TEXT) {
    // Keep the text colour, move the « Secondaire » colour towards the page background until the text reads on it.
    let secondary = c.background
    for (let t = 0.05; t <= 1.0001; t += 0.05) { const s = mix(c.secondary, c.background, t); if (contrastRatio(text, s) >= MIN_TEXT) { secondary = s; break } }
    out.push({ id: 'secondary', message: 'Les textes des blocs colorés seront peu lisibles', ratio: r(text, c.secondary), fix: { secondary } })
  }
  if (contrastRatio(c.button, c.background) < MIN_UI)
    out.push({ id: 'button', message: 'Vos boutons se confondront avec le fond', ratio: r(c.button, c.background), fix: { button: adjustToContrast(c.button, c.background, MIN_UI) } })
  return out
}

/** Every fix at once. */
export function fixColors<T extends StoreColors>(c: T): T {
  let next = { ...c }
  // Text first: the « secondary » fix depends on it.
  for (let i = 0; i < 4; i++) {
    const issues = contrastIssues(next)
    if (!issues.length) break
    next = { ...next, ...issues[0].fix }
  }
  return next
}
