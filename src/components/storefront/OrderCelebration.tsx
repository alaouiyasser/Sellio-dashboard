'use client'
// The moment the buyer presses « Commander »: a short scene that fits what the store sells (lib/order-scene.ts), played
// while the order is sent, then the thank-you page. Perfume: the bottle sprays; clothes: they drop into a bag with the
// store's logo, the bag goes into a delivery van; jewellery: the case closes on a glint; beauty / natural: a jar fills
// and shines; other stores: a parcel closes and leaves in the van. About 2 seconds, never longer than the order itself
// needs plus that; skipped when the buyer's phone asks for reduced motion, or when the merchant turned it off.
import { useId, type CSSProperties, type ReactNode } from 'react'
import { Check } from 'lucide-react'
import { sceneOf, type SceneItem } from '@/lib/order-scene'
import type { Look } from './kit'

/** The store's logo on the bag / parcel: its image, else its initial in the store's colours. */
function Mark({ l, x, y, size }: { l: Look; x: number; y: number; size: number }) {
  // One clip per mark (the bag and the van each carry the logo).
  const clip = `sf-oc-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`
  if (l.store.logo_url) return (
    <g>
      <circle cx={x} cy={y} r={size / 2 + 3} fill="#fff" />
      <clipPath id={clip}><circle cx={x} cy={y} r={size / 2} /></clipPath>
      <image href={l.store.logo_url} x={x - size / 2} y={y - size / 2} width={size} height={size} clipPath={`url(#${clip})`} preserveAspectRatio="xMidYMid slice" />
    </g>
  )
  return (
    <g>
      <circle cx={x} cy={y} r={size / 2 + 3} fill="#fff" />
      <text x={x} y={y + size * 0.18} textAnchor="middle" fontSize={size * 0.55} fontWeight={900} fill={l.c.button} fontFamily="inherit">{l.store.name.trim().charAt(0).toUpperCase()}</text>
    </g>
  )
}

/** What drops into the bag / parcel. Drawn around (0, 0), about 60 wide. */
function Item({ kind, fill, stroke }: { kind: SceneItem; fill: string; stroke: string }) {
  const p = { fill, stroke, strokeWidth: 2.5, strokeLinejoin: 'round' as const }
  switch (kind) {
    case 'tshirt': return <path {...p} d="M-14-26 L-30-18 L-38-2 L-26 3 L-22-6 L-22 28 L22 28 L22-6 L26 3 L38-2 L30-18 L14-26 Q0-16 -14-26 Z" />
    case 'abaya': return <path {...p} d="M-10-30 L-24-20 L-30 30 L30 30 L24-20 L10-30 Q0-22 -10-30 Z M0-24 L0 30" />
    case 'baby': return <g><path {...p} d="M-12-22 L-26-14 L-30 0 L-20 3 L-18-4 L-18 12 Q-18 24 0 24 Q18 24 18 12 L18-4 L20 3 L30 0 L26-14 L12-22 Q0-14 -12-22 Z" /><circle cx={-6} cy={4} r={2.5} fill={stroke} /><circle cx={6} cy={4} r={2.5} fill={stroke} /></g>
    case 'phone': return <g><rect {...p} x={-16} y={-28} width={32} height={56} rx={6} /><circle cx={0} cy={20} r={3} fill={stroke} /></g>
    case 'gear': return <g><circle {...p} r={18} /><circle r={7} fill="#fff" stroke={stroke} strokeWidth={2.5} />{[0, 45, 90, 135, 180, 225, 270, 315].map((a) => <rect key={a} x={-4} y={-28} width={8} height={10} rx={2} fill={fill} stroke={stroke} strokeWidth={2} transform={`rotate(${a})`} />)}</g>
    case 'vase': return <path {...p} d="M-10-28 L10-28 L8-20 Q24-8 20 12 Q16 28 0 28 Q-16 28 -20 12 Q-24-8 -8-20 Z" />
    default: return <g><rect {...p} x={-22} y={-22} width={44} height={44} rx={6} /><path d="M-22-6 L22-6 M0-22 L0-6" stroke={stroke} strokeWidth={2.5} /></g>
  }
}

/** The delivery van, facing the way it drives (to the end of the line: right, or left in Arabic through the mirror). */
function Van({ l }: { l: Look }) {
  return (
    <g>
      <rect x={0} y={0} width={86} height={50} rx={7} fill={l.c.button} />
      <path d="M86 12 L108 12 L122 32 L122 50 L86 50 Z" fill={l.c.button} />
      <path d="M90 16 L105 16 L115 30 L90 30 Z" fill="#fff" opacity={0.85} />
      <circle cx={22} cy={52} r={10} fill="#1f2937" /><circle cx={22} cy={52} r={4} fill="#e5e7eb" />
      <circle cx={100} cy={52} r={10} fill="#1f2937" /><circle cx={100} cy={52} r={4} fill="#e5e7eb" />
      <Mark l={l} x={43} y={25} size={26} />
    </g>
  )
}

export default function OrderCelebration({ l, done }: { l: Look; done: boolean }) {
  const scene = sceneOf(l.store.profile)
  const ink = '#1f2937'
  const pale = '#ffffff'
  const mirror = l.dir === 'rtl' ? 'scale(-1 1) translate(-320 0)' : undefined
  let art: ReactNode
  if (scene.kind === 'spray') {
    art = (
      <g>
        <g className="oc-bottle">
          <rect x={146} y={52} width={28} height={16} rx={3} fill={ink} className="oc-cap" />
          <rect x={155} y={66} width={10} height={12} fill={ink} />
          <rect x={126} y={76} width={68} height={92} rx={18} fill={l.c.button} opacity={0.92} />
          <rect x={136} y={92} width={16} height={58} rx={8} fill="#fff" opacity={0.35} />
          <Mark l={l} x={170} y={124} size={28} />
        </g>
        <ellipse className="oc-cloud" cx={240} cy={44} rx={70} ry={34} fill={l.c.primary} />
        {scene.particles.map((q, i) => (
          <circle key={i} className="oc-mist" cx={176} cy={58} r={q.r} fill={i % 2 ? l.c.primary : l.c.secondary}
            style={{ '--dx': `${q.dx}px`, '--dy': `${q.dy}px`, animationDelay: `${q.delay}ms` } as CSSProperties} />
        ))}
      </g>
    )
  } else if (scene.kind === 'jewel') {
    art = (
      <g>
        <rect x={110} y={110} width={100} height={56} rx={8} fill={l.c.button} />
        <rect x={118} y={104} width={84} height={14} rx={4} fill="#fff" opacity={0.25} />
        <g className="oc-ring"><circle cx={160} cy={98} r={14} fill="none" stroke="#d4a017" strokeWidth={5} /><path d="M152 84 L160 74 L168 84 Z" fill="#a5f3fc" stroke="#38bdf8" strokeWidth={1.5} /></g>
        <g className="oc-lid"><rect x={110} y={70} width={100} height={40} rx={8} fill={l.c.button} /><rect x={150} y={86} width={20} height={8} rx={3} fill="#d4a017" /></g>
        {[[96, 70], [224, 78], [160, 44]].map(([x, y], i) => <path key={i} className="oc-glint" style={{ animationDelay: `${900 + i * 120}ms` }} d={`M${x} ${y - 10} L${x + 3} ${y - 3} L${x + 10} ${y} L${x + 3} ${y + 3} L${x} ${y + 10} L${x - 3} ${y + 3} L${x - 10} ${y} L${x - 3} ${y - 3} Z`} fill="#facc15" />)}
      </g>
    )
  } else if (scene.kind === 'glow') {
    art = (
      <g>
        {scene.drop && <path className="oc-drop" d="M160 20 Q170 36 170 44 A10 10 0 0 1 150 44 Q150 36 160 20 Z" fill="#d97706" />}
        <rect x={118} y={84} width={84} height={18} rx={5} fill={ink} className="oc-jar-lid" />
        <rect x={112} y={100} width={96} height={70} rx={16} fill={l.c.button} />
        <rect x={124} y={112} width={14} height={44} rx={7} fill="#fff" opacity={0.3} />
        <Mark l={l} x={172} y={135} size={28} />
        {scene.particles.map((q, i) => (
          <circle key={i} className="oc-bubble" cx={160 + q.dx / 3} cy={100} r={q.r} fill={i % 3 ? l.c.primary : '#facc15'} fillOpacity={0.45}
            style={{ '--dx': `${q.dx}px`, '--dy': `${q.dy}px`, animationDelay: `${q.delay}ms` } as CSSProperties} />
        ))}
      </g>
    )
  } else {
    // bag (clothes) or box (everything else): the item drops in, it closes, the van takes it away.
    const bag = scene.kind === 'bag'
    art = (
      <g transform={mirror}>
        <g className="oc-pack">
          <g className="oc-item" transform="translate(160 40)"><Item kind={scene.item} fill={pale} stroke={ink} /></g>
          {bag ? (
            <g>
              <path d="M138 104 Q138 84 160 84 Q182 84 182 104" fill="none" stroke={ink} strokeWidth={4} />
              <path d="M120 102 L200 102 L208 172 L112 172 Z" fill={l.c.button} />
              <Mark l={l} x={160} y={138} size={30} />
            </g>
          ) : (
            <g>
              <path d="M116 108 L204 108 L204 170 L116 170 Z" fill="#c08a52" />
              <path className="oc-flap-l" d="M116 108 L160 108 L150 92 L112 92 Z" fill="#d6a46a" />
              <path className="oc-flap-r" d="M160 108 L204 108 L208 92 L170 92 Z" fill="#d6a46a" />
              <rect className="oc-tape" x={150} y={104} width={20} height={0} fill="#f5e6c8" />
              <Mark l={l} x={160} y={140} size={28} />
            </g>
          )}
        </g>
        <g className="oc-van"><g transform="translate(-130 116)"><Van l={l} /></g></g>
        <g className="oc-lines" stroke={ink} strokeWidth={3} strokeLinecap="round" opacity={0.4}><path d="M40 140 L70 140" /><path d="M30 156 L66 156" /><path d="M46 172 L72 172" /></g>
      </g>
    )
  }
  return (
    <div role="status" aria-live="polite" className="sf-oc" data-scene={scene.kind} style={{
      position: 'fixed', inset: 0, zIndex: 90, display: 'grid', placeItems: 'center', background: `${l.c.background}f2`, backdropFilter: 'blur(6px)', WebkitBackdropFilter: 'blur(6px)', color: l.s.text,
    }}>
      <style>{CSS}</style>
      <div style={{ display: 'grid', justifyItems: 'center', gap: 6, padding: 24, textAlign: 'center' }}>
        <svg viewBox="0 0 320 200" width="min(92vw, 440px)" aria-hidden style={{ overflow: 'visible' }}>
          <line x1={20} y1={180} x2={300} y2={180} stroke={l.s.text} strokeOpacity={0.12} strokeWidth={2} />
          {art}
        </svg>
        <div className="oc-done" style={{ display: 'grid', justifyItems: 'center', gap: 8 }}>
          <span style={{ width: 46, height: 46, borderRadius: 999, background: '#16a34a', color: '#fff', display: 'grid', placeItems: 'center', boxShadow: '0 8px 22px rgba(22,163,74,.35)' }}><Check size={26} strokeWidth={3} /></span>
          <strong style={{ fontSize: 20 }}>{l.tr('Commande envoyée !')}</strong>
          <span style={{ fontSize: 14, opacity: 0.75 }}>{done ? l.tr('Merci pour votre commande') : l.tr('Un instant…')}</span>
        </div>
      </div>
    </div>
  )
}

// Times in ms from the press. Item falls 0-500, closes 450-750, van comes 700-1150, takes it 1150-1350, leaves 1350-1900.
const CSS = `
.sf-oc { animation: oc-in .18s ease both; }
@keyframes oc-in { from { opacity: 0 } to { opacity: 1 } }
.sf-oc .oc-done { opacity: 0; animation: oc-rise .4s cubic-bezier(.2,.8,.2,1) 1.25s both; }
@keyframes oc-rise { from { opacity: 0; transform: translateY(10px) scale(.96) } to { opacity: 1; transform: none } }
.sf-oc .oc-item { animation: oc-drop .55s cubic-bezier(.5,0,.75,0) both; }
@keyframes oc-drop { 0% { transform: translate(160px, -40px) rotate(-14deg); opacity: 0 } 15% { opacity: 1 } 80% { transform: translate(160px, 118px) rotate(4deg); opacity: 1 } 100% { transform: translate(160px, 128px) scale(.6); opacity: 0 } }
.sf-oc .oc-pack { transform-box: view-box; transform-origin: 160px 172px; animation: oc-squash .3s ease .5s both, oc-load .4s cubic-bezier(.5,0,.3,1) 1.15s forwards; }
@keyframes oc-squash { 0% { transform: none } 40% { transform: scale(1.06, .92) } 100% { transform: none } }
@keyframes oc-load { 0% { transform: none } 45% { transform: translate(-70px, -46px) scale(.55) } 100% { transform: translate(-129px, -14px) scale(.3); opacity: 0 } }
.sf-oc .oc-flap-l, .sf-oc .oc-flap-r { transform-box: fill-box; animation: oc-flap .25s ease .5s both; }
.sf-oc .oc-flap-l { transform-origin: 100% 100%; } .sf-oc .oc-flap-r { transform-origin: 0% 100%; }
@keyframes oc-flap { from { transform: rotateX(0) } to { transform: scaleY(-.35) } }
.sf-oc .oc-tape { animation: oc-tape .2s ease .75s forwards; }
@keyframes oc-tape { to { height: 8px; y: 104px } }
.sf-oc .oc-van { animation: oc-van-in .45s cubic-bezier(.2,.8,.2,1) .7s both, oc-van-out .55s cubic-bezier(.6,0,.9,.4) 1.4s forwards; }
@keyframes oc-van-in { from { transform: translateX(-60px); opacity: 0 } to { transform: translateX(118px); opacity: 1 } }
@keyframes oc-van-out { from { transform: translateX(118px) } to { transform: translateX(520px) } }
.sf-oc .oc-lines { opacity: 0; animation: oc-lines .5s ease 1.4s both; }
@keyframes oc-lines { 0% { opacity: 0; transform: translateX(10px) } 40% { opacity: .4 } 100% { opacity: 0; transform: translateX(160px) } }
.sf-oc .oc-cap { animation: oc-press .9s ease .2s both; }
@keyframes oc-press { 0%, 100% { transform: none } 15%, 60% { transform: translateY(6px) } }
.sf-oc .oc-bottle { transform-box: fill-box; transform-origin: 50% 100%; animation: oc-pop .35s cubic-bezier(.2,.8,.2,1) both; }
@keyframes oc-pop { from { transform: scale(.6); opacity: 0 } to { transform: none; opacity: 1 } }
.sf-oc .oc-cloud { opacity: 0; transform-box: fill-box; transform-origin: 0% 60%; filter: blur(14px); animation: oc-cloud 1.3s ease-out .25s both; }
@keyframes oc-cloud { 0% { opacity: 0; transform: scale(.2) } 30% { opacity: .35 } 100% { opacity: 0; transform: scale(1.5) translateX(30px) } }
.sf-oc .oc-mist { opacity: 0; animation: oc-mist 1.2s ease-out both; filter: blur(1.2px); }
@keyframes oc-mist { 0% { transform: translate(0, 0) scale(.3); opacity: 0 } 15% { opacity: .8 } 100% { transform: translate(var(--dx), var(--dy)) scale(2.6); opacity: 0 } }
.sf-oc .oc-lid { transform-box: fill-box; transform-origin: 50% 100%; animation: oc-lid-open .3s ease both, oc-lid-close .3s cubic-bezier(.6,0,.4,1) .8s forwards; }
@keyframes oc-lid-open { from { transform: none } to { transform: translateY(-34px) rotate(-12deg) } }
@keyframes oc-lid-close { from { transform: translateY(-34px) rotate(-12deg) } to { transform: translateY(0) } }
.sf-oc .oc-ring { animation: oc-shine .8s ease both; }
@keyframes oc-shine { 0% { opacity: 0; transform: translateY(8px) } 40% { opacity: 1; transform: none } 85% { opacity: 1 } 100% { opacity: 0 } }
.sf-oc .oc-glint { transform-box: fill-box; transform-origin: center; opacity: 0; animation: oc-glint .5s ease both; }
@keyframes oc-glint { 0% { opacity: 0; transform: scale(0) rotate(0) } 50% { opacity: 1; transform: scale(1.1) rotate(45deg) } 100% { opacity: 0; transform: scale(.6) rotate(90deg) } }
.sf-oc .oc-drop { animation: oc-fall .6s cubic-bezier(.5,0,.75,0) both; }
@keyframes oc-fall { 0% { transform: translateY(-30px); opacity: 0 } 20% { opacity: 1 } 90% { transform: translateY(66px); opacity: 1 } 100% { transform: translateY(70px); opacity: 0 } }
.sf-oc .oc-jar-lid { animation: oc-jar 1.2s ease both; }
@keyframes oc-jar { 0%, 45% { transform: translate(18px, -26px) rotate(14deg) } 70%, 100% { transform: none } }
.sf-oc .oc-bubble { opacity: 0; animation: oc-bubble 1.2s ease-out both; }
@keyframes oc-bubble { 0% { transform: translate(0, 0) scale(.4); opacity: 0 } 25% { opacity: 1 } 100% { transform: translate(var(--dx), var(--dy)) scale(1); opacity: 0 } }
`
