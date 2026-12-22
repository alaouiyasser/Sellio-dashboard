// Paramètres → Mon compte: checks of the contact details and the new password. Pure, no runtime imports
// (tested by tests/accounts.test.mjs). Messages are French source strings, translated by tx() in the page.

/** WhatsApp number of the account, same rule as the API (normalizeQuizPhone): +2126XXXXXXXX or +2127XXXXXXXX. */
export function normalizePhone(input: unknown): string | null {
  if (typeof input !== 'string') return null
  let s = input.trim().replace(/[\s().\-]/g, '')
  if (s.startsWith('+')) s = s.slice(1)
  if (s.startsWith('00')) s = s.slice(2)
  if (!/^\d+$/.test(s)) return null
  let nsn = s.startsWith('212') ? s.slice(3) : s.startsWith('0') ? s.slice(1) : s
  if (nsn.startsWith('0')) nsn = nsn.slice(1)
  return /^[67]\d{8}$/.test(nsn) ? `+212${nsn}` : null
}

/** +212 6 12 34 56 78 (display only). */
export function formatPhone(e164: string | null | undefined): string {
  const m = /^\+212(\d)(\d{2})(\d{2})(\d{2})(\d{2})$/.exec(String(e164 ?? ''))
  return m ? `+212 ${m[1]} ${m[2]} ${m[3]} ${m[4]} ${m[5]}` : String(e164 ?? '')
}

export const isEmail = (v: string): boolean => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim())

export const PASSWORD_MIN = 8

/** Why the new password cannot be used, or null. */
export function passwordProblem(next: string, confirm: string, current?: string): string | null {
  if (next.length < PASSWORD_MIN) return 'Mot de passe : 8 caractères minimum'
  if (next.length > 72) return 'Mot de passe : 72 caractères maximum'
  if (!/[A-Za-z]/.test(next) || !/\d/.test(next)) return 'Utilisez des lettres et au moins un chiffre'
  if (next !== confirm) return 'Les mots de passe ne correspondent pas'
  if (current !== undefined && current === next) return 'Le nouveau mot de passe doit être différent de l’actuel'
  return null
}

/** 0 to 3 (weak, fair, good, strong) for the meter under the field. */
export function passwordStrength(pw: string): 0 | 1 | 2 | 3 {
  if (pw.length < PASSWORD_MIN) return 0
  let score = 0
  if (pw.length >= 12) score++
  if (/[a-z]/.test(pw) && /[A-Z]/.test(pw)) score++
  if (/\d/.test(pw) && /[^A-Za-z0-9]/.test(pw)) score++
  return Math.max(1, Math.min(3, score)) as 1 | 2 | 3
}

/** Supabase errors of a password change → a French source message (tx() translates it). */
export function passwordErrorMessage(e: { code?: string | null; message?: string | null } | null | undefined): string {
  const code = String(e?.code ?? '')
  const msg = String(e?.message ?? '').toLowerCase()
  if (code === 'same_password' || msg.includes('different from the old')) return 'Le nouveau mot de passe doit être différent de l’actuel'
  if (code === 'weak_password' || msg.includes('weak') || msg.includes('should be at least')) return 'Mot de passe trop faible : ajoutez des lettres, des chiffres et des symboles'
  if (code === 'over_email_send_rate_limit' || code === 'over_request_rate_limit' || msg.includes('rate limit') || msg.includes('security purposes')) return 'Trop de tentatives : réessayez dans quelques minutes'
  if (code === 'otp_expired' || msg.includes('expired') || msg.includes('invalid')) return 'Code incorrect ou expiré'
  return 'Erreur, réessayez'
}
