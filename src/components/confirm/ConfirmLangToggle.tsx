'use client'

import { useLang } from '@/components/layout/LanguageProvider'

/** FR / العربية in one tap: the two languages of the confirmation app's users (EN / ES stay in the dashboard). */
export default function ConfirmLangToggle() {
  const { locale, setLocale } = useLang()
  const next = locale === 'ar' ? 'fr' : 'ar'
  return (
    <button type="button" onClick={() => setLocale(next)} aria-label={next === 'ar' ? 'العربية' : 'Français'}
      className="flex h-10 min-w-10 items-center justify-center rounded-full border border-border bg-card px-3 text-sm font-bold">
      {next === 'ar' ? 'ع' : 'FR'}
    </button>
  )
}
