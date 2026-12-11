// Browser signals for the quiz lock (/demarrer). The API hashes them; nothing is readable in clear there.
// - lsDeviceId: random id kept in localStorage (survives cookie clearing);
// - fingerprint: FingerprintJS v3 (MIT, open source) visitorId, computed in the browser only.
// Both are best effort: a missing value never blocks the visitor.
const LS_KEY = 'sellio_quiz_did'

function lsDeviceId(): string | null {
  try {
    const cur = localStorage.getItem(LS_KEY)
    if (cur && /^[A-Za-z0-9_-]{16,64}$/.test(cur)) return cur
    const id = crypto.randomUUID()
    localStorage.setItem(LS_KEY, id)
    return id
  } catch { return null }
}

let fp: Promise<string | null> | null = null
function fingerprint(): Promise<string | null> {
  fp ??= (async () => {
    try {
      const FingerprintJS = (await import('@fingerprintjs/fingerprintjs')).default
      const agent = await FingerprintJS.load({ monitoring: false })
      const { visitorId } = await agent.get()
      return /^[0-9a-f]{16,64}$/i.test(visitorId) ? visitorId : null
    } catch { return null }
  })()
  return fp
}

export async function deviceSignals(): Promise<{ lsDeviceId: string | null; fingerprint: string | null }> {
  const timeout = new Promise<null>((r) => setTimeout(() => r(null), 2500))
  return { lsDeviceId: lsDeviceId(), fingerprint: await Promise.race([fingerprint(), timeout]) }
}
