'use client'

// The scan field of the team app (Emballage, Retours). A barcode scanner (USB or Bluetooth) types the code and
// Enter into the focused field; on phones whose browser can read barcodes (BarcodeDetector), « Caméra » opens
// the camera and reads the carrier's label. Otherwise the code is typed by hand.
import { useEffect, useRef, useState } from 'react'
import { Camera, Loader2, ScanLine, X } from 'lucide-react'
import { tx } from '@/lib/i18n'
import { cleanScan } from '@/lib/confirm'

type Detector = { detect: (src: CanvasImageSource) => Promise<Array<{ rawValue: string }>> }
const detectorCtor = (): (new (o?: { formats?: string[] }) => Detector) | null =>
  typeof window !== 'undefined' && 'BarcodeDetector' in window ? (window as any).BarcodeDetector : null

export default function ScanBox({ onCode, busy, label, autoFocus = true }: { onCode: (code: string) => void; busy?: boolean; label: string; autoFocus?: boolean }) {
  const [value, setValue] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [camera, setCamera] = useState(false)
  const [canCamera] = useState(() => !!detectorCtor())
  const input = useRef<HTMLInputElement>(null)

  function submit(raw: string) {
    const code = cleanScan(raw)
    if (!code) { setError(tx('Code illisible : réessayez ou tapez-le.')); return }
    setError(null); setValue('')
    onCode(raw.trim())
    input.current?.focus()
  }

  return (
    <div className="rounded-2xl border border-border bg-card p-3">
      <form onSubmit={(e) => { e.preventDefault(); if (!busy) submit(value) }} className="flex gap-2">
        <label className="sr-only" htmlFor="scan-input">{label}</label>
        <input id="scan-input" ref={input} autoFocus={autoFocus} value={value} onChange={(e) => setValue(e.target.value)} placeholder={label}
          autoComplete="off" autoCapitalize="characters" dir="ltr" inputMode="text"
          className="h-12 min-w-0 flex-1 rounded-xl border border-border bg-background px-3 font-mono text-base" />
        <button type="submit" disabled={busy || !value.trim()} aria-label={tx('Valider le code')} className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-brand text-brand-foreground disabled:opacity-50">
          {busy ? <Loader2 size={18} className="animate-spin" /> : <ScanLine size={20} />}
        </button>
        {canCamera && (
          <button type="button" onClick={() => setCamera(true)} aria-label={tx('Caméra')} className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-border">
            <Camera size={20} />
          </button>
        )}
      </form>
      {error && <p role="alert" className="mt-2 text-sm text-destructive">{error}</p>}
      {camera && <CameraScan onClose={() => setCamera(false)} onCode={(c) => { setCamera(false); submit(c) }} />}
    </div>
  )
}

/** Full-screen camera that reads the first barcode it sees, then closes. */
function CameraScan({ onCode, onClose }: { onCode: (code: string) => void; onClose: () => void }) {
  const video = useRef<HTMLVideoElement>(null)
  const [error, setError] = useState<string | null>(null)
  const done = useRef(onCode)
  useEffect(() => { done.current = onCode }, [onCode])
  useEffect(() => {
    let stream: MediaStream | null = null
    let stop = false
    const Ctor = detectorCtor()
    if (!Ctor) return
    const detector = new Ctor({ formats: ['code_128', 'code_39', 'ean_13', 'qr_code', 'itf', 'codabar', 'data_matrix'] })
    navigator.mediaDevices?.getUserMedia({ video: { facingMode: 'environment' } }).then(async (s) => {
      stream = s
      if (!video.current) return
      video.current.srcObject = s
      await video.current.play().catch(() => {})
      const tick = async () => {
        if (stop || !video.current) return
        try {
          const hits = await detector.detect(video.current)
          const v = hits.find((h) => cleanScan(h.rawValue))?.rawValue
          if (v) { navigator.vibrate?.(60); done.current(v); return }
        } catch { /* next frame */ }
        setTimeout(tick, 250)
      }
      tick()
    }).catch(() => setError(tx('Caméra refusée : autorisez-la dans les réglages, ou tapez le code.')))
    return () => { stop = true; stream?.getTracks().forEach((t) => t.stop()) }
  }, [])
  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-black" role="dialog" aria-modal="true" aria-label={tx('Caméra')}>
      <video ref={video} playsInline muted className="h-full w-full object-cover" />
      <div className="pointer-events-none absolute inset-x-8 top-1/2 h-32 -translate-y-1/2 rounded-2xl border-2 border-white/80" />
      {error && <p className="absolute inset-x-4 top-16 rounded-xl bg-black/70 p-3 text-center text-sm text-white">{error}</p>}
      <button type="button" onClick={onClose} aria-label={tx('Fermer')} className="absolute end-4 top-4 flex h-11 w-11 items-center justify-center rounded-full bg-white/20 text-white" style={{ marginTop: 'env(safe-area-inset-top)' }}>
        <X size={20} />
      </button>
      <p className="absolute inset-x-0 bottom-10 text-center text-sm text-white">{tx('Visez le code-barre de l’étiquette')}</p>
    </div>
  )
}
