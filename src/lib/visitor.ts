// Is the person on /demarrer real? (25 Dec 2026, founder's rule: Meta must learn from real merchants only.)
// The page counts presses and keys (counts only, never what is typed or where) and sends them with the quiz answers;
// the API decides (sellio: modules/quiz/visitor.ts) whether to give back the ids of the ad events. It never refuses a
// sign-up. No imports: tested in tests/visitor.test.mjs with a fake browser.

export interface VisitorProof { automated: boolean; taps: number; centered: number; keys: number; test: boolean }

/** /demarrer?test=1 on this browser: the founder's own tries, nothing goes to Meta. ?test=0 turns it off. */
export const TEST_KEY = 'sellio_test_visit'
const COUNTS_KEY = 'sellio_quiz_presses'

export function testVisit(): boolean {
  try {
    const asked = new URLSearchParams(window.location.search).get('test')
    if (asked === '1') localStorage.setItem(TEST_KEY, '1')
    else if (asked === '0') localStorage.removeItem(TEST_KEY)
    return localStorage.getItem(TEST_KEY) === '1'
  } catch { return false }
}

/** A browser that says it is a program. Real phones and in-app browsers (Instagram, Facebook) never do. */
const PROGRAM = /compatible;|^dalvik\/|headless|externalhit|meta-external|(?<!cu)bot[/;)]/i
export function automatedBrowser(): boolean {
  try { return navigator.webdriver === true || PROGRAM.test(navigator.userAgent) } catch { return false }
}

const counts = { taps: 0, centered: 0, keys: 0 }
let watching = false

/** An automation tool presses the exact centre of what it clicks; a finger practically never does. */
function onCentre(e: { target: EventTarget | null; clientX: number; clientY: number }): boolean {
  const el = (e.target as Element | null)?.closest?.('button, a, input, label')
  if (!el) return false
  const r = el.getBoundingClientRect()
  return Math.abs(e.clientX - (r.left + r.width / 2)) <= 1.5 && Math.abs(e.clientY - (r.top + r.height / 2)) <= 1.5
}

/** Starts counting (once per page). The counts survive a reload of the tab. */
export function watchVisitor(): void {
  if (watching || typeof window === 'undefined') return
  watching = true
  try {
    const old = JSON.parse(sessionStorage.getItem(COUNTS_KEY) ?? '{}') as Record<string, unknown>
    for (const k of ['taps', 'centered', 'keys'] as const) if (Number.isInteger(old[k]) && (old[k] as number) > 0) counts[k] = old[k] as number
  } catch { /* private mode */ }
  const keep = () => { try { sessionStorage.setItem(COUNTS_KEY, JSON.stringify(counts)) } catch { /* private mode */ } }
  const press = (e: Event) => {
    if (!e.isTrusted) return   // clicked by code
    counts.taps++
    if ('clientX' in e && onCentre(e as PointerEvent)) counts.centered++
    keep()
  }
  // Old iPhones without pointer events still count.
  window.addEventListener('PointerEvent' in window ? 'pointerdown' : 'touchstart', press, { capture: true, passive: true })
  window.addEventListener('keydown', (e) => { if (e.isTrusted) { counts.keys++; keep() } }, { capture: true, passive: true })
}

export function visitorProof(): VisitorProof {
  return { automated: automatedBrowser(), ...counts, test: testVisit() }
}
