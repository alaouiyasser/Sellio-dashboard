// Keeps an installed service worker up to date in a tab that stays open.
// The browser looks for a new /sw.js only on a full page load, and the dashboard moves between pages without one:
// a tab opened before a deploy kept the old worker (and its old offline page) until the next full reload.
// So we also ask for an update when the tab comes back to the front, when the network returns, and every hour,
// never more than once every 10 minutes. The worker itself takes over at once (skipWaiting + clients.claim).

export const MIN_GAP_MS = 10 * 60 * 1000
export const EVERY_MS = 60 * 60 * 1000

/** True when enough time passed since the last update check. */
export function shouldCheck(lastAt: number, now: number): boolean {
  return !(lastAt > 0) || now - lastAt >= MIN_GAP_MS
}

type Reg = { update: () => Promise<unknown> }

/** Starts the checks; returns a function that stops them. Never throws. */
export function keepWorkerFresh(reg: Reg, win: Window = window, doc: Document = document): () => void {
  let lastAt = Date.now()   // register() has just checked
  const check = () => {
    const now = Date.now()
    if (!shouldCheck(lastAt, now)) return
    lastAt = now
    reg.update().catch(() => { /* offline or server down: next time */ })
  }
  const onVisible = () => { if (doc.visibilityState === 'visible') check() }
  doc.addEventListener('visibilitychange', onVisible)
  win.addEventListener('online', check)
  const id = win.setInterval(check, EVERY_MS)
  return () => {
    doc.removeEventListener('visibilitychange', onVisible)
    win.removeEventListener('online', check)
    win.clearInterval(id)
  }
}
