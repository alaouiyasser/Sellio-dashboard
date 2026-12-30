import type { Metadata } from 'next'
import StoreStudio from '@/components/store/studio/StoreStudio'

// « Votre boutique en direct »: the store editor, full screen (no dashboard menu: the store needs the room).
// Behind the dashboard sign-in like every page outside /storefront (src/proxy.ts).
export const metadata: Metadata = { title: 'Éditeur de boutique — Sellio' }

export default function EditorPage() {
  return <StoreStudio />
}
