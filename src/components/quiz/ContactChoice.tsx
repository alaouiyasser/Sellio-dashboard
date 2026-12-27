'use client'
// End of the sign-up, on the waiting screen (founder, 27 Dec 2026): the account already exists, so nobody is lost
// if he stops here. He chooses how Sellio contacts him (WhatsApp or a call) and a 2-hour slot in Morocco time
// (slots come from the API: none already past), and can start the WhatsApp conversation with the message typed.
// Skipping it is fine: he stays on the founder's call list as before. API: modules/onboarding/contact-slots.ts.
import { useState } from 'react'
import { toast } from 'sonner'
import { CheckCircle2, Loader2, MessageCircle, Phone } from 'lucide-react'
import { gateApi, type ContactChannel, type Gate } from '@/lib/onboarding-gate-api'
import { intlLocale, tx } from '@/lib/i18n'

const TZ = 'Africa/Casablanca'
export const slotLabel = (hour: number) => tx('{0} h – {1} h', [hour, hour + 2])
function dayLabel(day: 0 | 1 | 2, at: string): string {
  if (day === 0) return tx('Aujourd’hui')
  if (day === 1) return tx('Demain')
  const l = new Intl.DateTimeFormat(intlLocale(), { timeZone: TZ, weekday: 'short', day: 'numeric' }).format(new Date(at))
  return l.charAt(0).toUpperCase() + l.slice(1)
}
/** « samedi 28 décembre, 10 h – 12 h » for a chosen slot. */
function whenLabel(at: string): string {
  const d = new Date(at)
  const hour = Number(new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: '2-digit', hourCycle: 'h23' }).format(d))
  return `${new Intl.DateTimeFormat(intlLocale(), { timeZone: TZ, weekday: 'long', day: 'numeric', month: 'long' }).format(d)} · ${slotLabel(hour)}`
}
/** Inside Instagram's or Facebook's own browser a new tab does not reach WhatsApp: open it in place there. */
const inAppBrowser = () => typeof navigator !== 'undefined' && /Instagram|FBAN|FBAV|FB_IAB/i.test(navigator.userAgent)

export default function ContactChoice({ gate, onSaved }: { gate: Gate; onSaved: (g: Gate) => void }) {
  const saved = gate.callRequest?.channel && gate.callRequest.preferredAt ? { channel: gate.callRequest.channel, at: gate.callRequest.preferredAt } : null
  const days = gate.contactSlots ?? []
  const [changing, setChanging] = useState(false)
  const [channel, setChannel] = useState<ContactChannel | null>(saved?.channel ?? null)
  const [day, setDay] = useState<0 | 1 | 2>(days[0]?.day ?? 0)
  const [busy, setBusy] = useState<string | null>(null)
  const digits = String(gate.supportWhatsapp ?? '').replace(/\D/g, '')
  const wa = digits.length >= 8 && digits.length <= 15 && gate.activationText
    ? `https://wa.me/${digits}?text=${encodeURIComponent(gate.activationText)}` : null

  async function pick(at: string) {
    if (!channel || busy) return
    setBusy(at)
    try {
      const g = await gateApi.contactChoice(channel, at)
      onSaved(g); setChanging(false)
      toast.success(channel === 'whatsapp' ? tx('C’est noté : nous vous écrivons sur WhatsApp {0}.', [whenLabel(at)]) : tx('C’est noté : nous vous appelons {0}.', [whenLabel(at)]))
    } catch (e) {
      if ((e as { status?: number }).status === 409) { window.location.replace('/dashboard'); return }   // activated meanwhile
      toast.error(tx((e as Error).message))
    } finally { setBusy(null) }
  }

  const current = days.find((d) => d.day === day) ?? days[0]
  return (
    <div className="flex flex-col gap-3">
      {saved && !changing ? (
        <div className="flex items-center gap-3 rounded-xl border border-border p-4">
          <CheckCircle2 className="h-5 w-5 shrink-0 text-brand" />
          <div className="min-w-0 flex-1 text-sm">
            <div className="font-semibold text-foreground">{saved.channel === 'whatsapp' ? tx('Message WhatsApp prévu') : tx('Appel prévu')}</div>
            <div className="text-muted-foreground">{whenLabel(saved.at)}</div>
          </div>
          <button type="button" onClick={() => setChanging(true)} className="text-xs font-semibold text-brand hover:underline">{tx('Changer')}</button>
        </div>
      ) : (
        <div className="rounded-xl border border-border p-4">
          <p className="mb-3 text-sm font-semibold text-foreground">{tx('Comment préférez-vous être contacté ?')}</p>
          <div className="grid grid-cols-2 gap-2">
            {([['whatsapp', MessageCircle, 'WhatsApp'], ['appel', Phone, 'Appel']] as const).map(([id, Icon, label]) => (
              <button key={id} type="button" onClick={() => setChannel(id)} aria-pressed={channel === id}
                className={`flex min-h-12 items-center justify-center gap-2 rounded-lg border px-3 py-3 text-sm font-semibold transition ${channel === id ? 'border-brand bg-brand/5 text-foreground ring-2 ring-brand/20' : 'border-border text-muted-foreground hover:border-brand/50'}`}>
                <Icon className="h-4 w-4" /> {tx(label)}
              </button>
            ))}
          </div>
          {channel && current && (
            <>
              <p className="mb-2 mt-4 text-sm font-semibold text-foreground">{tx('Quand cela vous convient-il ?')} <span className="font-normal text-muted-foreground">{tx('(heure du Maroc)')}</span></p>
              <div className="mb-2 flex flex-wrap gap-2">
                {days.map((d) => (
                  <button key={d.date} type="button" onClick={() => setDay(d.day)} aria-pressed={current.day === d.day}
                    className={`whitespace-nowrap rounded-full border px-3 py-1.5 text-xs font-semibold transition ${current.day === d.day ? 'border-brand bg-brand text-brand-foreground' : 'border-border text-muted-foreground'}`}>
                    {dayLabel(d.day, d.slots[0]!.at)}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-3 gap-2">
                {current.slots.map((s) => (
                  <button key={s.at} type="button" disabled={busy !== null} onClick={() => pick(s.at)}
                    aria-pressed={saved?.at === s.at}
                    className={`flex min-h-11 items-center justify-center gap-1 whitespace-nowrap rounded-lg border px-1 py-2.5 text-xs font-medium transition disabled:opacity-60 ${saved?.at === s.at ? 'border-brand bg-brand/5 text-foreground' : 'border-border text-foreground hover:border-brand/50'}`}>
                    {busy === s.at && <Loader2 className="h-3.5 w-3.5 animate-spin" />} {slotLabel(s.hour)}
                  </button>
                ))}
              </div>
            </>
          )}
        </div>
      )}
      {wa && (
        <a href={wa} {...(inAppBrowser() ? {} : { target: '_blank', rel: 'noopener noreferrer' })}
          className="flex min-h-12 w-full items-center justify-center gap-2 rounded-lg bg-brand px-4 py-3 text-center text-sm font-semibold text-brand-foreground transition hover:opacity-90">
          <MessageCircle className="h-4 w-4 shrink-0" /> {tx('Démarrer la conversation sur WhatsApp')}
        </a>
      )}
    </div>
  )
}
