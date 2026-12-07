import { useDeferredValue, useEffect, useMemo, useState } from 'react'
import { ArrowUpRight, Check, Loader2, PenLine } from 'lucide-react'
import { Link, useNavigate } from 'react-router'
import { Button } from '@/components/ui/Button'
import { Chip, StatusBadge } from '@/components/ui/Pill'
import { UserAvatar } from '@/components/ui/UserAvatar'
import { CompanyLogo } from '@/components/startups/CompanyLogo'
import { ContactNotice } from '@/components/outreach/ContactNotice'
import { useCandidateProfile } from '@/lib/profile/context'
import { ApiError, draftEmail, loadFounderEmails, useOutreach } from '@/lib/outreach/data'
import { contactBlocked, useContactStates } from '@/lib/outreach/contact'
import { useStartups } from '@/lib/startups/data'
import { rankPeople } from '@/lib/startups/people'

const PAGE = 25
const httpsOnly = (href: string | null) => href && /^https:\/\//.test(href) ? href : undefined

export default function People() {
  const { profile } = useCandidateProfile()
  const [state, reload] = useStartups()
  const { rows: outreach } = useOutreach()
  const navigate = useNavigate()
  const [query, setQuery] = useState('')
  const [shown, setShown] = useState(PAGE)
  const [emails, setEmails] = useState<Awaited<ReturnType<typeof loadFounderEmails>>>({})
  const [writing, setWriting] = useState<string | null>(null)
  const [problem, setProblem] = useState<string | null>(null)
  const deferred = useDeferredValue(query)
  useEffect(() => { document.title = 'People | Standout' }, [])

  const ranked = useMemo(() => state.kind === 'ready' ? rankPeople(state.startups, profile, deferred) : [], [state, profile, deferred])
  const visible = ranked.slice(0, shown)
  const key = visible.map((person) => person.founder.id).join(',')
  const contact = useContactStates(visible.map((person) => person.founder.id))
  useEffect(() => {
    if (!key) return
    let active = true
    void loadFounderEmails(key.split(',')).then((found) => { if (active) setEmails((previous) => ({ ...previous, ...found })) })
    return () => { active = false }
  }, [key])

  async function write(founderId: string, jobId: string | null) {
    setWriting(founderId); setProblem(null)
    try { navigate(`/app/outreach/${(await draftEmail({ founder_id: founderId, job_id: jobId })).outreach.id}`) }
    catch (failure) { setProblem((failure as ApiError).message); setWriting(null) }
  }

  return (
    <main className="mx-auto max-w-4xl px-5 pb-20 pt-10 sm:px-8 sm:pt-14">
      <h1 className="display text-4xl leading-[1.08] sm:text-5xl">People to write to</h1>
      <p className="mt-3 max-w-2xl text-[15px] leading-relaxed text-ink-muted">Founders ranked by what you share: a school, an employer, a city, and whether their company is hiring for what you do. Each reason comes from your resume and their own public page.</p>
      <label className="mt-8 block">
        <span className="sr-only">Search people</span>
        <input type="search" value={query} onChange={(event) => { setQuery(event.target.value); setShown(PAGE) }} maxLength={80} placeholder="Search by name, company, city or industry"
          className="h-10 w-full rounded-[10px] border border-line-strong bg-canvas px-3 text-sm shadow-soft outline-none placeholder:text-ink-subtle focus:border-ink focus:ring-2 focus:ring-ink/10" />
      </label>
      {problem && <p role="alert" className="mt-3 text-sm text-invalid">{problem}</p>}

      <section aria-live="polite" className="mt-6 space-y-3">
        {state.kind === 'loading' && [0, 1, 2, 3].map((i) => <div key={i} className="h-28 animate-pulse rounded-2xl border border-line-strong bg-canvas" />)}
        {state.kind === 'error' && <div role="alert" className="rounded-2xl border border-line-strong bg-canvas p-6 text-sm"><p className="font-medium">We couldn’t load people.</p><Button className="mt-4" size="sm" onClick={reload}>Try again</Button></div>}
        {state.kind === 'ready' && ranked.length === 0 && <div className="rounded-2xl border border-dashed border-line-strong bg-canvas p-8 text-center text-sm text-ink-muted">No one matches that search.</div>}
        {visible.map(({ founder, startup, match, reasons }) => {
          const email = emails[founder.id]
          const existing = outreach?.find((o) => o.founder_id === founder.id)
          const gate = contact[founder.id]
          return (
            <article key={founder.id} className="rounded-2xl border border-line-strong bg-canvas p-4 shadow-soft sm:p-5">
              <div className="flex items-start gap-4">
                <span className="relative shrink-0">
                  <UserAvatar name={founder.full_name} photo={httpsOnly(founder.avatar_url)} className="size-12 rounded-full" />
                  <CompanyLogo name={startup.name} src={startup.logo_url} small className="absolute -bottom-1 -right-1" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <h2 className="text-base font-semibold">{founder.full_name}</h2>
                    {email && <StatusBadge status={email.status} />}
                  </div>
                  {email && !['invalid', 'unknown'].includes(email.status) && <p className="break-all text-xs text-ink-muted">{email.email}</p>}
                  <p className="text-sm text-ink-muted">{founder.title ?? 'Founder'} · <Link className="hover:underline" to={`/app/startups/${startup.slug}#f-${founder.id}`}>{startup.name}</Link></p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {startup.city && <Chip>{startup.city}</Chip>}
                    {startup.industry && <Chip>{startup.industry}</Chip>}
                    {startup.startup_jobs.length > 0 && <Chip className="bg-verified-soft text-verified">{startup.startup_jobs.length} open {startup.startup_jobs.length === 1 ? 'role' : 'roles'}</Chip>}
                  </div>
                  {founder.bio && <p className="mt-2 line-clamp-2 text-[13px] text-ink-muted">{founder.bio}</p>}
                  {reasons.length > 0 && <ul className="mt-3 space-y-1 text-[13px]">{reasons.map((reason) => <li key={reason} className="flex gap-1.5"><Check className="mt-0.5 size-3.5 shrink-0 text-verified" aria-hidden /><span>{reason}</span></li>)}</ul>}
                  <div className="mt-3 flex flex-wrap gap-2">
                    {existing
                      ? <Link to={`/app/outreach/${existing.id}`} className="inline-flex h-8 items-center gap-1.5 rounded-md border border-line-strong px-3 text-[13px] font-medium hover:bg-surface"><PenLine className="size-3.5" aria-hidden /> Open your email</Link>
                      : contactBlocked(gate) ? null
                      : <button type="button" disabled={writing !== null || !profile} onClick={() => void write(founder.id, match.jobs[0]?.id ?? null)} className="inline-flex h-8 items-center gap-1.5 rounded-md bg-ink px-3 text-[13px] font-medium text-white disabled:opacity-50">{writing === founder.id ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : <PenLine className="size-3.5" aria-hidden />} Write email</button>}
                    <Link to={`/app/startups/${startup.slug}#f-${founder.id}`} className="inline-flex h-8 items-center rounded-md px-3 text-[13px] font-medium text-ink-muted hover:bg-surface hover:text-ink">View profile</Link>
                    {httpsOnly(founder.linkedin_url) && <a href={httpsOnly(founder.linkedin_url)} target="_blank" rel="noopener noreferrer" className="inline-flex h-8 items-center gap-1 rounded-md px-3 text-[13px] font-medium text-ink-muted hover:bg-surface hover:text-ink">LinkedIn <ArrowUpRight className="size-3" aria-hidden /></a>}
                  </div>
                  <ContactNotice state={gate} company={startup.name} className="mt-3" />
                </div>
              </div>
            </article>
          )
        })}
        {ranked.length > shown && <div className="pt-2 text-center"><Button variant="secondary" onClick={() => setShown((n) => n + PAGE)}>Show more ({ranked.length - shown} left)</Button></div>}
      </section>
    </main>
  )
}
