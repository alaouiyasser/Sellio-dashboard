'use client'
// First-visit guide, the part that is always in the shell: asks the API once per page load whether this merchant has a
// visit to see, and loads the visit itself (drawing, texts, animation) only then. Most page loads: nothing to show,
// remembered in this browser, no request at all.
import { useCallback, useEffect, useRef, useState } from 'react'
import dynamic from 'next/dynamic'
import { createClient } from '@/lib/supabase'
import { sessionUser } from '@/lib/session-user'
import { isHidden, withHidden } from '@/lib/checklist'
import { fetchGuide } from '@/lib/guide-api'
import { GUIDE_EVENT, GUIDE_OFF_KEY, onLoad, type GuideInfo, type GuideStepId } from '@/lib/guide'

const GuideTour = dynamic(() => import('./GuideTour'), { ssr: false })

/** Kept outside React: changing the language re-mounts the whole app, and the visit must go on where it was. */
export interface GuideRun { info: GuideInfo; mode: 'welcome' | 'visit' | 'paused' | 'choosing' | 'end'; step: GuideStepId | null }
let current: GuideRun | null = null

const BLANK: GuideInfo = { open: false, status: null, step: null, name: null, shop: null, ordersBucket: null }

export default function GuideHost({ onMenu }: { onMenu: (open: boolean) => void }) {
  const [run, setRunState] = useState<GuideRun | null>(current)
  const setRun = useCallback((r: GuideRun | null) => { current = r; setRunState(r) }, [])
  const user = useRef<string>('')

  /** Nothing left to show to this account here: not asked again. */
  const off = useCallback(() => {
    try { if (user.current) localStorage.setItem(GUIDE_OFF_KEY, withHidden(localStorage.getItem(GUIDE_OFF_KEY), user.current)) } catch { /* private mode */ }
  }, [])

  useEffect(() => {
    if (current) return
    let alive = true
    ;(async () => {
      const { data } = await sessionUser(createClient())
      user.current = data.user?.id ?? ''
      if (!user.current || !alive) return
      try { if (isHidden(localStorage.getItem(GUIDE_OFF_KEY), user.current)) return } catch { /* ask the API */ }
      const info = await fetchGuide()
      if (!alive || current) return
      const what = onLoad(info)
      if (what === 'nothing') off()
      else setRun({ info, mode: what === 'welcome' ? 'welcome' : 'paused', step: info.step as GuideStepId | null })
    })().catch(() => { /* older API or network: the dashboard works without the visit */ })
    return () => { alive = false }
  }, [off, setRun])

  // « Revoir la visite guidée », from « Aide » or the account menu.
  useEffect(() => {
    const again = async () => {
      setRun(null)
      const info = await fetchGuide().catch(() => BLANK)
      setRun({ info, mode: 'welcome', step: null })
    }
    window.addEventListener(GUIDE_EVENT, again)
    return () => window.removeEventListener(GUIDE_EVENT, again)
  }, [setRun])

  if (!run) return null
  return <GuideTour run={run} setRun={setRun} onMenu={onMenu} onOver={off} />
}
