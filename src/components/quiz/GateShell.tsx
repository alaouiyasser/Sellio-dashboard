'use client'
// Frame of the blocking screens shown before the dashboard opens (profile, delivery company).
import { LogOut } from 'lucide-react'
import { createClient } from '@/lib/supabase'
import { AuthShell } from '@/components/auth/AuthShell'
import { tx } from '@/lib/i18n'
import { GATE_OK_KEY } from '@/lib/onboarding-gate-api'

export function GateShell({ subtitle, children }: { subtitle: string; children: React.ReactNode }) {
  async function logout() {
    try { sessionStorage.removeItem(GATE_OK_KEY) } catch {}
    await createClient().auth.signOut({ scope: 'local' })   // this device only: other phones and computers stay signed in
    window.location.href = '/login'
  }
  return (
    <AuthShell subtitle={subtitle} footer={
      <button type="button" onClick={logout} className="inline-flex items-center gap-1.5 hover:text-foreground">
        <LogOut className="h-3.5 w-3.5" /> {tx('Se déconnecter')}
      </button>
    }>
      {children}
    </AuthShell>
  )
}
