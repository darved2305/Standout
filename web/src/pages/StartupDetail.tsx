import { useEffect, useState } from 'react'
import { ArrowLeft, ArrowUpRight, Globe, Loader2, PenLine } from 'lucide-react'
import { Link, useNavigate, useParams } from 'react-router'
import { Button } from '@/components/ui/Button'
import { Chip, StatusBadge } from '@/components/ui/Pill'
import { UserAvatar } from '@/components/ui/UserAvatar'
import { CompanyLogo } from '@/components/startups/CompanyLogo'
import { ContactNotice } from '@/components/outreach/ContactNotice'
import { useCandidateProfile } from '@/lib/profile/context'
import { ago, matchStartup, useStartups } from '@/lib/startups/data'
import { contactBlocked, useContactStates } from '@/lib/outreach/contact'
import { RankReasons } from '@/components/startups/RankReasons'
import { indexFor } from '@/lib/startups/rarity'
import { ApiError, draftEmail, loadFounderEmails, statusCopy, useOutreach } from '@/lib/outreach/data'
import NotFound from '@/pages/NotFound'

const safeLink = (href: string | null) => href && /^https:\/\//.test(href) ? href : null

export default function StartupDetail() {
  const { slug } = useParams()
  const { profile } = useCandidateProfile()
  const [state, reload] = useStartups()
  const startup = state.kind === 'ready' ? state.startups.find((s) => s.slug === slug) : undefined
  const navigate = useNavigate()
  const { rows: outreach } = useOutreach()
  const [emails, setEmails] = useState<Awaited<ReturnType<typeof loadFounderEmails>>>({})
  const [writing, setWriting] = useState<string | null>(null)
  const [writeError, setWriteError] = useState<string | null>(null)
  const founderKey = startup?.startup_founders.map((f) => f.id).join(',') ?? ''
  const contact = useContactStates(founderKey ? founderKey.split(',') : [])
  useEffect(() => {
    if (!founderKey) return
    let active = true
    void loadFounderEmails(founderKey.split(',')).then((found) => { if (active) setEmails(found) })
    return () => { active = false }
  }, [founderKey])
  useEffect(() => { document.title = startup ? `${startup.name} | Standout` : 'Startup | Standout' }, [startup])
  useEffect(() => { if (startup && location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView({ block: 'center' }) }, [startup])

  if (state.kind === 'loading') return <main className="mx-auto max-w-4xl px-5 pt-14 sm:px-8"><div className="h-64 animate-pulse rounded-2xl border border-line-strong bg-canvas" /></main>
  if (state.kind === 'error') return (
    <main className="mx-auto max-w-4xl px-5 pt-14 sm:px-8">
      <div role="alert" className="rounded-2xl border border-line-strong bg-canvas p-6 text-sm">
        <p className="font-medium">We couldn’t load this startup.</p>
        <Button className="mt-4" size="sm" onClick={reload}>Try again</Button>
      </div>
    </main>
  )
  if (!startup) return <NotFound />

  const match = matchStartup(startup, profile, undefined, indexFor(state.startups, profile))

  async function write(founderId: string) {
    setWriting(founderId); setWriteError(null)
    try {
      const result = await draftEmail({ founder_id: founderId, job_id: match.jobs[0]?.id ?? null })
      navigate(`/app/outreach/${result.outreach.id}`)
    } catch (failure) {
      setWriteError((failure as ApiError).message)
      setWriting(null)
    }
  }
  const website = safeLink(startup.website)
  const where = [startup.city, startup.year_founded ? `Founded ${startup.year_founded}` : null, startup.batch ? `YC ${startup.batch}` : null, ...startup.backers.filter((b) => b !== 'Y Combinator').map((b) => `Backed by ${b}`), startup.team_size ? `${startup.team_size} people` : null].filter(Boolean)

  return (
    <main className="mx-auto max-w-4xl px-5 pb-20 pt-8 sm:px-8 sm:pt-12">
      <Link to="/app" className="inline-flex items-center gap-1.5 text-sm text-ink-muted hover:text-ink"><ArrowLeft className="size-4" aria-hidden /> All startups</Link>
      <header className="mt-6 flex items-start gap-4">
        <CompanyLogo name={startup.name} src={startup.logo_url} className="size-16" />
        <div className="min-w-0">
          <h1 className="display break-words text-3xl leading-tight sm:text-4xl">{startup.name}</h1>
          {startup.one_liner && <p className="mt-1 text-[15px] text-ink-muted">{startup.one_liner}</p>}
          <div className="mt-3 flex flex-wrap items-center gap-1.5">
            {where.map((item) => <Chip key={String(item)}>{item}</Chip>)}
            {startup.industry && <Chip>{startup.industry}</Chip>}
            {website && <a href={website} target="_blank" rel="noopener noreferrer" className="inline-flex h-6 items-center gap-1 rounded-md border border-line-strong px-2 text-xs font-medium hover:bg-surface"><Globe className="size-3" aria-hidden /> Website</a>}
          </div>
        </div>
      </header>

      {match.reasons.length > 0 && (
        <section className="mt-8 rounded-2xl border border-line-strong bg-canvas p-5" aria-labelledby="fit">
          <h2 id="fit" className="text-sm font-semibold">Why this could fit you</h2>
          <RankReasons groups={match.groups} perGroup={4} className="mt-2 space-y-3 text-sm" />
        </section>
      )}

      {startup.description && (
        <section className="mt-8" aria-labelledby="about">
          <h2 id="about" className="text-sm font-semibold">About</h2>
          <p className="mt-2 whitespace-pre-line text-[15px] leading-relaxed text-ink-muted">{startup.description}</p>
        </section>
      )}

      <section className="mt-10" aria-labelledby="founders">
        <h2 id="founders" className="text-sm font-semibold">Founders</h2>
        {writeError && <p role="alert" className="mt-2 text-sm text-invalid">{writeError}</p>}
        {startup.startup_founders.length === 0
          ? <p className="mt-2 text-sm text-ink-muted">We haven’t found public founder details for this company yet.</p>
          : (
            <ul className="mt-3 grid gap-3 sm:grid-cols-2">
              {startup.startup_founders.map((founder) => (
                <li key={founder.id} id={`f-${founder.id}`} className="scroll-mt-6 rounded-2xl border border-line-strong bg-canvas p-4 target:ring-2 target:ring-ink/20">
                  <div className="flex items-center gap-3">
                    <UserAvatar name={founder.full_name} photo={safeLink(founder.avatar_url) ?? undefined} className="size-11 rounded-full" />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold">{founder.full_name}</p>
                      {founder.title && <p className="truncate text-xs text-ink-muted">{founder.title}</p>}
                    </div>
                  </div>
                  {founder.bio && <p className="mt-3 line-clamp-4 text-[13px] leading-relaxed text-ink-muted">{founder.bio}</p>}
                  {emails[founder.id] ? (
                    <div className="mt-3 rounded-lg bg-surface p-2.5 text-xs">
                      <div className="flex flex-wrap items-center gap-2"><StatusBadge status={emails[founder.id].status} /><span className="break-all font-medium">{['invalid', 'unknown'].includes(emails[founder.id].status) ? 'No working address found' : emails[founder.id].email}</span></div>
                      <p className="mt-1 text-ink-muted">{statusCopy[emails[founder.id].status].note}</p>
                    </div>
                  ) : <p className="mt-3 text-xs text-ink-muted">We haven’t found an email for this founder yet.</p>}
                  <div className="mt-3 flex flex-wrap items-center gap-3 text-xs font-medium">
                    {outreach?.find((o) => o.founder_id === founder.id)
                      ? <Link to={`/app/outreach/${outreach.find((o) => o.founder_id === founder.id)!.id}`} className="inline-flex h-8 items-center gap-1.5 rounded-md border border-line-strong px-3 text-[13px] hover:bg-surface"><PenLine className="size-3.5" aria-hidden /> Open your email</Link>
                      : contactBlocked(contact[founder.id]) ? null
                      : <button type="button" onClick={() => void write(founder.id)} disabled={writing !== null || !profile} className="inline-flex h-8 items-center gap-1.5 rounded-md bg-ink px-3 text-[13px] text-white disabled:opacity-50">{writing === founder.id ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : <PenLine className="size-3.5" aria-hidden />} Write email</button>}
                    {safeLink(founder.linkedin_url) && <a className="inline-flex items-center gap-1 hover:underline" href={safeLink(founder.linkedin_url)!} target="_blank" rel="noopener noreferrer">LinkedIn <ArrowUpRight className="size-3" aria-hidden /></a>}
                    {safeLink(founder.twitter_url) && <a className="inline-flex items-center gap-1 hover:underline" href={safeLink(founder.twitter_url)!} target="_blank" rel="noopener noreferrer">X <ArrowUpRight className="size-3" aria-hidden /></a>}
                  </div>
                  <ContactNotice state={contact[founder.id]} company={startup.name} className="mt-3" />
                </li>
              ))}
            </ul>
          )}
      </section>

      <section className="mt-10" aria-labelledby="roles">
        <h2 id="roles" className="text-sm font-semibold">Open roles {match.jobs.length > 0 && <span className="font-normal text-ink-muted">({match.jobs.length})</span>}</h2>
        {match.jobs.length === 0
          ? <p className="mt-2 text-sm text-ink-muted">No open roles listed right now. This page updates when they post one.</p>
          : (
            <ul className="mt-3 divide-y divide-line rounded-2xl border border-line-strong bg-canvas">
              {match.jobs.map((job) => (
                <li key={job.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 p-4">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium">{job.title}</p>
                    <p className="mt-0.5 text-xs text-ink-muted">
                      {[job.location, job.remote && 'Remote friendly', job.employment_type, job.salary, job.equity && `Equity ${job.equity}`, job.min_experience, job.posted_at && `Posted ${ago(job.posted_at)}`].filter(Boolean).join(' · ')}
                    </p>
                    {job.skills.length > 0 && <div className="mt-2 flex flex-wrap gap-1">{job.skills.slice(0, 8).map((skill) => <Chip key={skill}>{skill}</Chip>)}</div>}
                  </div>
                  <a href={job.url} target="_blank" rel="noopener noreferrer" className="inline-flex h-8 items-center gap-1 rounded-md border border-line-strong px-3 text-[13px] font-medium hover:bg-surface">View role <ArrowUpRight className="size-3.5" aria-hidden /></a>
                </li>
              ))}
            </ul>
          )}
      </section>

      <p className="mt-10 text-xs text-ink-subtle">
        Details checked {ago(startup.details_synced_at) || 'recently'} from {safeLink(startup.source_url) ? <a className="underline" href={safeLink(startup.source_url)!} target="_blank" rel="noopener noreferrer">Y Combinator’s page</a> : 'public sources'} and the company’s job board.
      </p>
    </main>
  )
}
