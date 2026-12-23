'use client'

import { useEffect } from 'react'
import { Loader2 } from 'lucide-react'
import { createClient } from '@/lib/supabase'
import { apiPost } from '@/lib/auth-client'
import { afterLoginPath } from '@/lib/after-login'
import { sellioSignupMeta, sellioTrackSignup } from '@/lib/sellio-pixel'

export const dynamic = 'force-dynamic'

export default function AuthCallback() {
  useEffect(() => {
    const supabase = createClient()
    let done = false
    async function route(userId: string, accessToken: string) {
      if (done) return
      done = true
      const { data: tenant } = await supabase.from('tenants').select('id').eq('id', userId).maybeSingle()
      if (tenant) { window.location.href = afterLoginPath(); return }
      // The API takes the account from the token and the answers from the passed quiz (httpOnly cookie).
      // No passed quiz → no account: back to /demarrer, signed out.
      const { res, data } = await apiPost('/api/auth/signup', { meta: sellioSignupMeta() }, accessToken)
      if (res.status === 403 && data?.error === 'quiz_required') {
        await supabase.auth.signOut({ scope: 'local' })
        window.location.href = '/demarrer?compte=aucun'
        return
      }
      if (!res.ok) {
        await supabase.auth.signOut({ scope: 'local' })
        // His email is on an account he opened with his phone number: Google never opens it, the login page says how.
        window.location.href = data?.error === 'account_phone_login' ? '/login?e=phone'
          : data?.error === 'email_already_registered' ? '/login?e=email' : '/login?e=signup'
        return
      }
      await sellioTrackSignup(data?.metaEventId)
      window.location.href = '/dashboard'   // the delivery step (/configuration/livraison) opens from there
    }
    supabase.auth.getSession().then(({ data }) => {
      if (data.session) route(data.session.user.id, data.session.access_token)
    })
    const { data: sub } = supabase.auth.onAuthStateChange((_e, session) => {
      if (session) route(session.user.id, session.access_token)
    })
    const t = setTimeout(() => { if (!done) window.location.href = '/login' }, 6000)
    return () => { sub.subscription.unsubscribe(); clearTimeout(t) }
  }, [])

  return (
    <div className="flex min-h-screen items-center justify-center bg-background">
      <Loader2 className="h-6 w-6 animate-spin text-brand" />
    </div>
  )
}
