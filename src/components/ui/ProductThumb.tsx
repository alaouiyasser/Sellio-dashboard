'use client'
// The product's photo next to an order (founder, 22 Dec 2026: « bash tshal t3raf produit bla mat9rah »).
// No photo (Shopify orders, older imports) or a broken link: a calm box icon of the same size, so lists stay aligned.
import { useState } from 'react'
import { Package } from 'lucide-react'
import { safeImage } from '@/lib/product-images'

const SIZES = { sm: 'h-10 w-10', md: 'h-12 w-12', lg: 'h-16 w-16' } as const

export function ProductThumb({ src, size = 'md', alt = '', className = '' }: { src?: string | null; size?: keyof typeof SIZES; alt?: string; className?: string }) {
  const url = safeImage(src)
  const [broken, setBroken] = useState<string | null>(null)
  const box = `${SIZES[size]} shrink-0 overflow-hidden rounded-xl border border-border bg-muted ${className}`
  if (!url || broken === url) {
    return <span className={`${box} flex items-center justify-center text-muted-foreground`} aria-hidden="true"><Package size={size === 'lg' ? 22 : 18} /></span>
  }
  return (
    <span className={box}>
      {/* eslint-disable-next-line @next/next/no-img-element -- store photos come from many hosts (YouCan, Woo, Supabase) */}
      <img src={url} alt={alt} loading="lazy" decoding="async" referrerPolicy="no-referrer" className="h-full w-full object-cover" onError={() => setBroken(url)} />
    </span>
  )
}
