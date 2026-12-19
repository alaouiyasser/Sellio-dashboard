'use client'
// A figure that counts from 0 (first show) or from its previous value (period changed) to its value, fast
// then slowing down (lib/count-up.ts). No layout shift: the final text is laid out invisibly underneath and
// the moving text sits on top of it in the same cell, with tabular figures. Screen readers get the final
// value only. Reduced motion: the value at once.
import { useEffect, useRef, useState } from 'react'
import { countDuration, frameValue } from '@/lib/count-up'

export default function CountUp({ value, format = (n) => String(n), decimals = 0 }: {
  value: number; format?: (n: number) => string; decimals?: number
}) {
  const target = Number.isFinite(value) ? value : 0
  const [shown, setShown] = useState(0)
  const from = useRef(0)
  const raf = useRef(0)

  useEffect(() => {
    const start = from.current
    const reduced = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    const ms = reduced ? 0 : countDuration(start, target)
    cancelAnimationFrame(raf.current)
    if (!ms) { from.current = target; raf.current = requestAnimationFrame(() => setShown(target)); return () => cancelAnimationFrame(raf.current) }
    const t0 = performance.now()
    const step = (now: number) => {
      const t = Math.min(1, (now - t0) / ms)
      const v = frameValue(start, target, t, decimals)
      from.current = v
      setShown(v)
      if (t < 1) raf.current = requestAnimationFrame(step)
    }
    raf.current = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf.current)
  }, [target, decimals])

  const finalText = format(target)
  return (
    <span style={{ display: 'inline-grid', fontVariantNumeric: 'tabular-nums' }}>
      <span aria-hidden style={{ gridArea: '1 / 1', visibility: 'hidden' }}>{finalText}</span>
      <span aria-hidden style={{ gridArea: '1 / 1' }}>{format(shown)}</span>
      <span style={{ position: 'absolute', width: 1, height: 1, overflow: 'hidden', clip: 'rect(0 0 0 0)', whiteSpace: 'nowrap' }}>{finalText}</span>
    </span>
  )
}
