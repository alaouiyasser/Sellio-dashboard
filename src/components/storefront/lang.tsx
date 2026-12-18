'use client'
// The buyer's language on the store pages (lib/store-i18n.ts): held by StoreShell, read by every store component.
// The switch is instant (no reload) and remembered in the sf_lang cookie, which the server reads on the next page
// (layout, metadata). Outside a store page (dashboard), the defaults: French, nothing switches.
import { createContext, useContext, type ReactNode } from 'react'
import {
  dirOf, fmtMoney, st, stApi, stn, stParts, type StoreLang,
} from '@/lib/store-i18n'

export interface StoreLangValue {
  lang: StoreLang
  dir: 'ltr' | 'rtl'
  setLang: (lang: StoreLang) => void
  /** UI text in the buyer's language (key: the French text). */
  t: (fr: string, vars?: ReadonlyArray<string | number>) => string
  /** Count-dependent text (STORE_PLURALS). */
  tn: (fr: string, n: number, vars?: ReadonlyArray<string | number>) => string
  /** A French message from the Sellio API (or the page's own checks), translated when known. */
  api: (msg: string | null | undefined) => string
  money: (n: number) => string
}

export const storeLangValue = (lang: StoreLang, setLang: (l: StoreLang) => void = () => {}): StoreLangValue => ({
  lang, dir: dirOf(lang), setLang,
  t: (fr, vars) => st(lang, fr, vars),
  tn: (fr, n, vars) => stn(lang, fr, n, vars),
  api: (msg) => stApi(lang, msg),
  money: (n) => fmtMoney(lang, n),
})

const Ctx = createContext<StoreLangValue>(storeLangValue('fr'))

export function StoreLangProvider({ value, children }: { value: StoreLangValue; children: ReactNode }) {
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export const useStoreLang = () => useContext(Ctx)

/** A translated sentence with React nodes in its placeholders ("Plus que {0} pour la livraison gratuite"). */
export function rich(lang: StoreLang, fr: string, nodes: ReactNode[]): ReactNode[] {
  return stParts(lang, fr).map((x, i) => (typeof x === 'number' ? <span key={i}>{nodes[x]}</span> : x))
}
