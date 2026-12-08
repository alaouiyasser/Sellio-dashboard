// "Money in" sound for delivered orders while the dashboard is open. Synthesized with Web Audio
// (no audio file). Browsers block sound until the user has interacted with the page, so the audio
// context is created on the first click/tap; before that, play() does nothing.

let ctx: AudioContext | null = null
let armed = false

function unlock() {
  try {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!AC) return
    ctx ??= new AC()
    if (ctx.state === 'suspended') ctx.resume().catch(() => {})
  } catch { /* no sound, nothing else changes */ }
}

/** Two bright notes, then a short shimmer: distinct from the system notification sound. */
function ring(c: AudioContext) {
  const t0 = c.currentTime + 0.01
  const note = (freq: number, start: number, dur: number, gain: number, type: OscillatorType = 'triangle') => {
    const o = c.createOscillator(), g = c.createGain()
    o.type = type; o.frequency.value = freq
    g.gain.setValueAtTime(0.0001, t0 + start)
    g.gain.exponentialRampToValueAtTime(gain, t0 + start + 0.01)
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + start + dur)
    o.connect(g).connect(c.destination)
    o.start(t0 + start); o.stop(t0 + start + dur + 0.02)
  }
  note(1318.5, 0, 0.18, 0.18)        // E6
  note(1760, 0.09, 0.32, 0.2)        // A6
  note(3520, 0.12, 0.25, 0.04, 'sine')
}

/** Ring only for "delivered" items newer than everything already seen; never on the first load (seen = null). */
export function shouldRing(seen: number | null, list: { id: number; event?: string }[]): boolean {
  return seen !== null && list.some((n) => n.id > seen && n.event === 'delivered')
}

export const cashSound = {
  unlockOnFirstClick() {
    if (armed || typeof window === 'undefined') return
    armed = true
    const once = () => { unlock(); window.removeEventListener('pointerdown', once, true); window.removeEventListener('keydown', once, true) }
    window.addEventListener('pointerdown', once, true)
    window.addEventListener('keydown', once, true)
  },
  play() {
    try { if (ctx && ctx.state === 'running') ring(ctx) } catch { /* never breaks the bell */ }
  },
}
