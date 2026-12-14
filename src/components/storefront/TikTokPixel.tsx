'use client'
// The merchant's TikTok pixels. Rendered by StoreShell ONLY when tiktokToLoad() gives codes (pixels ON, store host,
// not a preview): otherwise this component is not in the page and no TikTok script is loaded.
import { useEffect, useRef, useState } from 'react'
import { usePathname } from 'next/navigation'
import { installTtq, ttPage } from '@/lib/tiktok-pixel'

export default function TikTokPixel({ codes }: { codes: string[] }) {
  const pathname = usePathname()
  // Installed while rendering (client only, idempotent), like MetaPixel: the product page's ViewContent (a child
  // effect, run before this component's) must find ttq already there. First page view here, once.
  useState(() => { if (installTtq(codes)) ttPage() })
  // Every client-side navigation afterwards (StoreShell stays mounted between store pages).
  const first = useRef(true)
  useEffect(() => {
    if (first.current) { first.current = false; return }
    ttPage()
  }, [pathname])
  return null
}
