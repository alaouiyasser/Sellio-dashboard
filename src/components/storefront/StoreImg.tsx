'use client'
// A store image that downloads the copy fitting the screen (lib/store-image.ts): srcset + sizes for images of the
// store-images bucket, the original for anything else. When a copy is missing (image uploaded before copies
// existed), the browser's error drops the srcset and the original is shown instead.
// `priority`: the page's main photo (hero, product photo): fetched first and never lazy (Largest Contentful Paint).
import { useCallback, useState, type CSSProperties } from 'react'
import { imageSizes, variantSrcSet, type ImageSpot } from '@/lib/store-image'

export default function StoreImg({ src, alt = '', spot, priority = false, style, className, onSize }: {
  src: string; alt?: string; spot: ImageSpot; priority?: boolean; style?: CSSProperties; className?: string
  /** The photo's own size once loaded (the product card chooses how to frame it). */
  onSize?: (size: { w: number; h: number }) => void
}) {
  const srcSet = variantSrcSet(src)
  // The src whose copies failed to load: that image is then shown from its original.
  const [failed, setFailed] = useState<string | null>(null)
  const withCopies = !!srcSet && failed !== src
  // A copy that failed before React hydrated fires no onError: check the element once it is mounted. currentSrc is
  // empty while a lazy image has not started loading, so only a real failed request counts.
  const ref = useCallback((img: HTMLImageElement | null) => {
    if (img && withCopies && img.complete && img.naturalWidth === 0 && img.currentSrc) setFailed(src)
    // Already loaded before React hydrated: onLoad will not fire.
    if (img && onSize && img.complete && img.naturalWidth) onSize({ w: img.naturalWidth, h: img.naturalHeight })
  }, [src, withCopies, onSize])
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img ref={ref} src={src} alt={alt} className={className} style={style}
      srcSet={withCopies ? srcSet : undefined} sizes={withCopies ? imageSizes(spot) : undefined}
      loading={priority ? 'eager' : 'lazy'} fetchPriority={priority ? 'high' : undefined} decoding={priority ? undefined : 'async'}
      onLoad={onSize ? (e) => { const i = e.currentTarget; if (i.naturalWidth) onSize({ w: i.naturalWidth, h: i.naturalHeight }) } : undefined}
      onError={() => { if (withCopies) setFailed(src) }} />
  )
}
