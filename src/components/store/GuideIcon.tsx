// Icons of the kinds of article in the size guide editor (trousers and dress do not exist in lucide).
import { Baby, Footprints, Layers, PencilRuler, Shirt } from 'lucide-react'
import type { GuideType } from '@/lib/size-guide'

const Outline = ({ d }: { d: string }) => (
  <svg width={22} height={22} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={d} /></svg>
)

export default function GuideIcon({ type }: { type: GuideType | 'autre' }) {
  switch (type) {
    case 'haut': return <Shirt size={22} aria-hidden />
    case 'bas': return <Outline d="M7 3h10l2 18h-5l-2-11-2 11H5L7 3Zm-.4 4h10.8" />
    case 'robe': return <Outline d="M9 3v3.500L10 11 5 21h14L14 11l1-4.500V3c-1 1.500-2 2-3 2s-2-.5-3-2Zm1 8h4" />
    case 'ensemble': return <Layers size={22} aria-hidden />
    case 'chaussures': return <Footprints size={22} aria-hidden />
    case 'enfant': return <Baby size={22} aria-hidden />
    default: return <PencilRuler size={22} aria-hidden />
  }
}
