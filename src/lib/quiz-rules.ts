// Pure rules of the quiz page (no imports: tested with node --test, tests/quiz-rules.test.mjs).

/** utm_* + fbclid of the landing URL (and fbp / fbc when Sellio's pixel is on). */
export function attributionFromUrl(search: string, meta?: { fbp?: string; fbc?: string }): Record<string, string> {
  const q = new URLSearchParams(search)
  const out: Record<string, string> = {}
  for (const k of ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term', 'fbclid']) {
    const v = q.get(k)?.trim()
    if (v) out[k] = v.slice(0, k === 'fbclid' ? 500 : 200)
  }
  if (meta?.fbp) out.fbp = meta.fbp
  if (meta?.fbc) out.fbc = meta.fbc
  return out
}

/** Steps shown for these answers (the website question is skipped when « no_site » is chosen). */
export function visibleSteps(pains: string[] | null | undefined): number[] {
  return (pains ?? []).includes('no_site') ? [1, 2, 3, 5, 6] : [1, 2, 3, 4, 5, 6]
}

/** Same as the API: Arabic-Indic and Persian digits become 0-9, the marks of a number copied from the contacts are dropped. */
export function latinDigits(input: string): string {
  return input
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[\u06f0-\u06f9]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/[\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, '')
}

/** Same check as the API (06 / 07 + 8 digits, every usual spelling). */
export function isMoroccanMobile(input: string): boolean {
  let s = latinDigits(input).replace(/[\s().\-]/g, '')
  if (s.startsWith('+')) s = s.slice(1)
  if (s.startsWith('00')) s = s.slice(2)
  if (s.startsWith('212')) s = s.slice(3)
  if (s.startsWith('0')) s = s.slice(1)
  return /^[67]\d{8}$/.test(s)
}
