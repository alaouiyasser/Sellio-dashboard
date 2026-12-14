'use client'
// The merchant's Meta pixels. Rendered by StoreShell ONLY when pixelsToLoad() gives ids (pixels ON, store host,
// not a preview): otherwise this component is not in the page and no Meta script is loaded.
import { useEffect, useRef, useState } from 'react'
import { usePathname } from 'next/navigation'
import { installFbq, track } from '@/lib/meta-pixel'

export default function MetaPixel({ pixelIds }: { pixelIds: string[] }) {
  const pathname = usePathname()
  // Installed while rendering (client only, idempotent), not in an effect: child effects run before the
  // parent's, and the product page's ViewContent must find fbq already there. First PageView here, once.
  useState(() => { if (installFbq(pixelIds)) track('PageView') })
  // Every client-side navigation afterwards (StoreShell stays mounted between store pages).
  const first = useRef(true)
  useEffect(() => {
    if (first.current) { first.current = false; return }
    track('PageView')
  }, [pathname])
  return null
}
