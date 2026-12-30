// Visual tokens of the store themes (« Conversion »: the Essentiel look with bigger, bolder order buttons). Shared by the wizard's phone preview
// (components/store/PhonePreview.tsx) and the public store (app/storefront), so both look the same.
import type { ThemeId } from './store-api'
import { onColor } from './store-contrast'

export interface ThemeTokens {
  radius: number; imgRadius: number
  /** Buttons only, when they differ from `radius` (Naturel: pills). */
  btnRadius?: number
  btnWeight: number; btnSize: number; btnPad: string; upper: boolean; heroPad: string; h1: number
}

/** Phone preview sizes (300 px wide mockup). */
export const THEME: Record<ThemeId, ThemeTokens> = {
  impact: { radius: 10, imgRadius: 10, btnWeight: 900, btnSize: 13, btnPad: '13px 10px', upper: true, heroPad: '18px 14px 20px', h1: 24 },
  essentiel: { radius: 8, imgRadius: 6, btnWeight: 600, btnSize: 12, btnPad: '10px 10px', upper: false, heroPad: '16px 14px', h1: 18 },
  elegance: { radius: 0, imgRadius: 0, btnWeight: 400, btnSize: 11, btnPad: '11px 10px', upper: true, heroPad: '14px 16px 22px', h1: 21 },
  conversion: { radius: 10, imgRadius: 8, btnWeight: 800, btnSize: 13, btnPad: '13px 10px', upper: false, heroPad: '16px 14px', h1: 20 },
  editorial: { radius: 0, imgRadius: 0, btnWeight: 700, btnSize: 11, btnPad: '11px 12px', upper: true, heroPad: '16px 14px', h1: 26 },
  vitrine: { radius: 10, imgRadius: 10, btnWeight: 800, btnSize: 12, btnPad: '11px 10px', upper: false, heroPad: '16px 14px', h1: 20 },
  naturel: { radius: 14, btnRadius: 999, imgRadius: 18, btnWeight: 600, btnSize: 12, btnPad: '11px 16px', upper: false, heroPad: '16px 14px 20px', h1: 21 },
  tech: { radius: 10, imgRadius: 12, btnWeight: 700, btnSize: 12, btnPad: '11px 12px', upper: false, heroPad: '16px 14px', h1: 21 },
}

/** Same themes at web-page size (the public store). */
export const WEB_THEME: Record<ThemeId, ThemeTokens> = {
  impact: { radius: 12, imgRadius: 12, btnWeight: 900, btnSize: 16, btnPad: '16px 22px', upper: true, heroPad: '48px 20px 56px', h1: 44 },
  essentiel: { radius: 10, imgRadius: 8, btnWeight: 600, btnSize: 15, btnPad: '13px 20px', upper: false, heroPad: '40px 20px', h1: 34 },
  elegance: { radius: 0, imgRadius: 0, btnWeight: 400, btnSize: 13, btnPad: '15px 26px', upper: true, heroPad: '40px 20px 56px', h1: 40 },
  conversion: { radius: 12, imgRadius: 10, btnWeight: 800, btnSize: 16, btnPad: '16px 22px', upper: false, heroPad: '40px 20px', h1: 36 },
  editorial: { radius: 0, imgRadius: 0, btnWeight: 700, btnSize: 13, btnPad: '15px 26px', upper: true, heroPad: '40px 20px 48px', h1: 88 },
  vitrine: { radius: 12, imgRadius: 12, btnWeight: 800, btnSize: 15, btnPad: '14px 22px', upper: false, heroPad: '36px 20px', h1: 44 },
  naturel: { radius: 16, btnRadius: 999, imgRadius: 24, btnWeight: 600, btnSize: 15, btnPad: '14px 26px', upper: false, heroPad: '40px 20px 56px', h1: 44 },
  tech: { radius: 12, imgRadius: 14, btnWeight: 700, btnSize: 15, btnPad: '14px 22px', upper: false, heroPad: '48px 20px', h1: 48 },
}

/** Black or white text on a colour, whichever contrasts more (WCAG contrast ratio, lib/store-contrast.ts). */
export const readable = onColor
