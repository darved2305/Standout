import { useEffect } from 'react'
import { ArrowLeft, ArrowUpRight, Check, Globe } from 'lucide-react'
import { Link, useParams } from 'react-router'
import { Button } from '@/components/ui/Button'
import { Chip } from '@/components/ui/Pill'
import { UserAvatar } from '@/components/ui/UserAvatar'
import { CompanyLogo } from '@/components/startups/CompanyLogo'
import { useCandidateProfile } from '@/lib/profile/context'
import { ago, matchStartup, useStartups } from '@/lib/startups/data'
import NotFound from '@/pages/NotFound'

const safeLink = (href: string | null) => href && /^https:\/\//.test(href) ? href : null

export default function StartupDetail() {
  const { slug } = useParams()
  const { profile } = useCandidateProfile()
  const [state, reload] = useStartups()
  const startup = state.kind === 'ready' ? state.startups.find((s) => s.slug === slug) : undefined
  useEffect(() => { document.title = startup ? `${startup.name} | Standout` : 'Startup | Standout' }, [startup])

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

  const match = matchStartup(startup, profile)
  const website = safeLink(startup.website)
  const where = [startup.city, startup.year_founded ? `Founded ${startup.year_founded}` : null, startup.batch ? `YC ${startup.batch}` : null, startup.team_size ? `${startup.team_size} people` : null].filter(Boolean)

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
          <ul className="mt-2 space-y-1.5 text-sm">
            {match.reasons.map((reason) => <li key={reason} className="flex gap-2"><Check className="mt-0.5 size-4 shrink-0 text-verified" aria-hidden />{reason}</li>)}
          </ul>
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
        {startup.startup_founders.length === 0
          ? <p className="mt-2 text-sm text-ink-muted">We haven’t found public founder details for this company yet.</p>
          : (
            <ul className="mt-3 grid gap-3 sm:grid-cols-2">
              {startup.startup_founders.map((founder) => (
                <li key={founder.id} className="rounded-2xl border border-line-strong bg-canvas p-4">
                  <div className="flex items-center gap-3">
                    <UserAvatar name={founder.full_name} photo={safeLink(founder.avatar_url) ?? undefined} className="size-11 rounded-full" />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold">{founder.full_name}</p>
                      {founder.title && <p className="truncate text-xs text-ink-muted">{founder.title}</p>}
                    </div>
                  </div>
                  {founder.bio && <p className="mt-3 line-clamp-4 text-[13px] leading-relaxed text-ink-muted">{founder.bio}</p>}
                  <div className="mt-3 flex gap-3 text-xs font-medium">
                    {safeLink(founder.linkedin_url) && <a className="inline-flex items-center gap-1 hover:underline" href={safeLink(founder.linkedin_url)!} target="_blank" rel="noopener noreferrer">LinkedIn <ArrowUpRight className="size-3" aria-hidden /></a>}
                    {safeLink(founder.twitter_url) && <a className="inline-flex items-center gap-1 hover:underline" href={safeLink(founder.twitter_url)!} target="_blank" rel="noopener noreferrer">X <ArrowUpRight className="size-3" aria-hidden /></a>}
                  </div>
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
