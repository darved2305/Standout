import { useEffect, useState, type FormEvent } from 'react'
import { Link, useLocation } from 'react-router'
import { Check } from 'lucide-react'
import { Logo } from '@/brand/Logo'
import { Button } from '@/components/ui/Button'
import { Field } from '@/components/ui/Input'
import { FormAlert } from '@/pages/AuthLayout'
import { optOut, useContactLimits } from '@/lib/outreach/contact'
import { domainOf, isSharedDomain, normaliseEmail } from '../../../supabase/functions/_shared/outreach/contact.ts'

type Done = { address: string; domain: string | null; shared: boolean }

export default function OptOut() {
  const { hash } = useLocation()
  const limits = useContactLimits()
  const [email, setEmail] = useState('')
  const [wholeDomain, setWholeDomain] = useState(false)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const [done, setDone] = useState<Done | null>(null)
  useEffect(() => { document.title = 'Opt out | Standout' }, [])
  useEffect(() => { if (hash) document.getElementById(hash.slice(1))?.scrollIntoView({ block: 'start' }) }, [hash])

  const address = normaliseEmail(email)
  const domain = address ? domainOf(address) : null
  const shared = domain ? isSharedDomain(domain) : false

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending) return
    if (!address) return setError('Enter one email address, like name@company.com.')
    setError(''); setPending(true)
    try {
      const result = await optOut(address, wholeDomain && !shared)
      setDone({ address, domain: result.whole_domain ? domain : null, shared: result.shared_domain })
    } catch (failure) { setError((failure as Error).message) } finally { setPending(false) }
  }

  return (
    <div className="min-h-dvh bg-canvas">
      <header className="mx-auto flex max-w-2xl items-center justify-between px-5 py-6 sm:px-8">
        <Link to="/" aria-label="Standout home" className="w-fit"><Logo /></Link>
        <Link to="/" className="text-sm text-ink-muted hover:text-ink">Back to Standout</Link>
      </header>
      <main className="mx-auto max-w-2xl px-5 pb-24 pt-8 sm:px-8 sm:pt-14">
        <h1 className="display text-4xl leading-[1.08] sm:text-5xl">Opt out of emails from Standout users</h1>
        <p className="mt-3 text-[15px] leading-relaxed text-ink-muted">Students use Standout to write to founders. Enter your email address and no one using Standout will be able to write to you. It takes effect right away. You don’t need an account.</p>

        {done ? (
          <section aria-live="polite" className="mt-8 rounded-2xl border border-verified/30 bg-verified-soft p-5 text-verified">
            <p className="flex items-center gap-2 text-base font-semibold"><Check className="size-5" aria-hidden /> You’re opted out.</p>
            <p className="mt-2 text-sm text-ink">Standout users can no longer write to <strong className="break-all">{done.address}</strong>{done.domain ? <>, or to anyone at <strong>{done.domain}</strong></> : ''}.</p>
            {done.shared && <p className="mt-2 text-sm text-ink">{domain} is a shared email provider, so we blocked only your address, not everyone who uses it.</p>}
            <Button variant="secondary" className="mt-4" onClick={() => { setDone(null); setEmail(''); setWholeDomain(false) }}>Opt out another address</Button>
          </section>
        ) : (
          <form onSubmit={onSubmit} noValidate className="mt-8 space-y-4 rounded-2xl border border-line-strong bg-canvas p-5 shadow-soft sm:p-6">
            {error && <FormAlert>{error}</FormAlert>}
            <Field label="Your email address" name="email" type="email" inputMode="email" autoComplete="email" maxLength={320} value={email} onChange={(event) => setEmail(event.target.value)} placeholder="name@company.com" required />
            <label className={`flex items-start gap-2.5 text-sm ${shared ? 'text-ink-subtle' : ''}`}>
              <input type="checkbox" checked={wholeDomain && !shared} disabled={shared} onChange={(event) => setWholeDomain(event.target.checked)} className="mt-0.5 size-4 rounded border-line-strong accent-ink" />
              <span>
                Also opt out everyone at <strong>{domain && !shared ? domain : 'my company’s email domain'}</strong>
                {shared && <span className="mt-0.5 block text-[13px]">{domain} is a shared email provider, so only your address is blocked.</span>}
              </span>
            </label>
            <Button type="submit" size="lg" className="w-full" disabled={pending}>{pending ? 'Saving…' : 'Opt out'}</Button>
            <p className="text-[13px] text-ink-muted">We keep only the address, so we can check it before any student writes.</p>
          </form>
        )}

        <section id="limits" aria-labelledby="limits-title" className="mt-14 scroll-mt-8">
          <h2 id="limits-title" className="text-base font-semibold">How Standout limits emails</h2>
          {limits === undefined && <div className="mt-3 h-12 animate-pulse rounded-xl bg-surface" />}
          {limits === null && <p className="mt-2 text-sm text-ink-muted">We couldn’t load the current limit. Reload to try again.</p>}
          {limits && (
            <p className="mt-2 text-[15px] leading-relaxed text-ink-muted">
              No more than <strong className="text-ink">{limits.max_students} different {limits.max_students === 1 ? 'student' : 'students'}</strong> can write to the same founder in any <strong className="text-ink">{limits.window_days} days</strong>. After that, the write button is turned off for everyone else until a spot opens. Opting out stops every student, right away.
            </p>
          )}
        </section>
      </main>
    </div>
  )
}
