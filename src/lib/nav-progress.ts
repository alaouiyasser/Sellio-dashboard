// The neon-blue bar at the top of the dashboard while a page loads (components/layout/NavProgress.tsx).
// No imports: tested with `node --test` (tests/nav-progress.test.mjs).

/** The bar stays at least this long once started, so a fast page change still shows it. */
export const MIN_VISIBLE_MS = 350

/** Where the bar goes next while the page is loading: fast at first, then ever slower, never past 90 %. */
export function trickle(p: number): number {
  if (!(p >= 0)) return 0.08
  if (p >= 0.9) return p
  const step = p < 0.2 ? 0.1 : p < 0.5 ? 0.04 : p < 0.8 ? 0.02 : 0.005
  return Math.min(0.9, p + step)
}

export interface ClickInfo {
  href: string | null; target: string | null; download: boolean; button: number
  meta: boolean; ctrl: boolean; shift: boolean; alt: boolean; defaultPrevented: boolean
}

/**
 * Does this link click open another page of the dashboard in this tab (so the bar should start)?
 * Not for new tabs, downloads, other sites, mailto/tel, "#…" anchors or the page already shown.
 */
export function startsNavigation(c: ClickInfo, current: { origin: string; pathname: string; search: string }): boolean {
  if (c.defaultPrevented || c.button !== 0 || c.meta || c.ctrl || c.shift || c.alt || c.download) return false
  if (c.target && c.target !== '_self') return false
  if (!c.href || c.href.startsWith('#')) return false
  let url: URL
  try { url = new URL(c.href, current.origin + current.pathname) } catch { return false }
  if (url.origin !== current.origin) return false
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return false
  return url.pathname !== current.pathname || url.search !== current.search
}
