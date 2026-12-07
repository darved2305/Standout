import { useDeferredValue, useEffect, useMemo, useState } from 'react'
import { ArrowUpRight, Check, Search } from 'lucide-react'
import { Link } from 'react-router'
import { Button } from '@/components/ui/Button'
import { Chip } from '@/components/ui/Pill'
import { CompanyLogo } from '@/components/startups/CompanyLogo'
import { useCandidateProfile } from '@/lib/profile/context'
import { interests } from '@/lib/profile/model'
import { ago, rankStartups, useStartups } from '@/lib/startups/data'
import { cn } from '@/lib/cn'

const PAGE = 30
const levelLabel = { strong: 'Strong fit', good: 'Good fit', explore: 'Worth a look' } as const
const levelClass = { strong: 'bg-verified-soft text-verified', good: 'bg-likely-soft text-likely', explore: 'bg-surface text-ink-muted' } as const

export default function Discover() {
  const { profile } = useCandidateProfile()
  const [state, reload] = useStartups()
  const [query, setQuery] = useState('')
  const [hiringOnly, setHiringOnly] = useState(false)
  const [area, setArea] = useState('')
  const [shown, setShown] = useState(PAGE)
  const deferred = useDeferredValue(query)
  useEffect(() => { document.title = 'Discover | Standout' }, [])

  const ranked = useMemo(
    () => state.kind === 'ready' ? rankStartups(state.startups, profile, { query: deferred, hiringOnly, area }) : [],
    [state, profile, deferred, hiringOnly, area],
  )
  const totals = state.kind === 'ready'
    ? {
      companies: state.startups.length,
      roles: state.startups.reduce((sum, s) => sum + s.startup_jobs.length, 0),
      updated: state.startups.reduce((latest, s) => (s.details_synced_at ?? '') > latest ? (s.details_synced_at ?? '') : latest, ''),
    }
    : null

  return (
    <main className="mx-auto max-w-5xl px-5 pb-20 pt-10 sm:px-8 sm:pt-14">
      <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-ink-muted">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-line-strong bg-canvas px-3 py-1.5 text-ink">
          <span className="size-1.5 rounded-full bg-live" aria-hidden /> Live
        </span>
        {totals && <span>{totals.companies} Indian startups · {totals.roles} open roles{totals.updated ? ` · checked ${ago(totals.updated)}` : ''}</span>}
      </div>
      <h1 className="display mt-4 text-4xl leading-[1.08] sm:text-5xl">Where you could start</h1>
      <p className="mt-3 max-w-2xl text-[15px] leading-relaxed text-ink-muted">
        Startups hiring in India right now, ranked by how well their open roles fit your resume and goals. Every reason comes from something they posted.
      </p>

      <div className="mt-8 flex flex-wrap items-center gap-2">
        <label className="relative min-w-60 flex-1">
          <span className="sr-only">Search startups</span>
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-subtle" aria-hidden />
          <input
            type="search" value={query} onChange={(event) => { setQuery(event.target.value); setShown(PAGE) }} maxLength={80} placeholder="Search by company, role or industry"
            className="h-10 w-full rounded-[10px] border border-line-strong bg-canvas pl-9 pr-3 text-sm shadow-soft outline-none placeholder:text-ink-subtle focus:border-ink focus:ring-2 focus:ring-ink/10"
          />
        </label>
        <label>
          <span className="sr-only">Role area</span>
          <select value={area} onChange={(event) => { setArea(event.target.value); setShown(PAGE) }} className="h-10 rounded-[10px] border border-line-strong bg-canvas px-3 text-sm shadow-soft outline-none focus:border-ink">
            <option value="">All role areas</option>
            {Object.entries(interests).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
          </select>
        </label>
        <Button variant={hiringOnly ? 'primary' : 'secondary'} aria-pressed={hiringOnly} onClick={() => { setHiringOnly((value) => !value); setShown(PAGE) }} className="h-10">
          Hiring now
        </Button>
      </div>

      <section aria-live="polite" className="mt-6 space-y-3">
        {state.kind === 'loading' && [0, 1, 2, 3].map((i) => <div key={i} className="h-28 animate-pulse rounded-2xl border border-line-strong bg-canvas" />)}
        {state.kind === 'error' && (
          <div role="alert" className="rounded-2xl border border-line-strong bg-canvas p-6 text-sm">
            <p className="font-medium">We couldn’t load the startups.</p>
            <p className="mt-1 text-ink-muted">Check your connection and try again.</p>
            <Button className="mt-4" size="sm" onClick={reload}>Try again</Button>
          </div>
        )}
        {state.kind === 'ready' && ranked.length === 0 && (
          <div className="rounded-2xl border border-dashed border-line-strong bg-canvas p-8 text-center text-sm text-ink-muted">
            No startups match. {query || hiringOnly || area ? 'Try fewer filters.' : 'The list is still filling in; check back in a few minutes.'}
          </div>
        )}
        {ranked.slice(0, shown).map(({ startup, match }) => (
          <Link key={startup.id} to={`/app/startups/${startup.slug}`} className="group block rounded-2xl border border-line-strong bg-canvas p-4 shadow-soft transition-shadow hover:shadow-card sm:p-5">
            <div className="flex items-start gap-4">
              <CompanyLogo name={startup.name} src={startup.logo_url} />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <h2 className="truncate text-base font-semibold">{startup.name}</h2>
                  {profile && match.score > 0 && <span className={cn('rounded-md px-1.5 py-0.5 text-[11px] font-medium', levelClass[match.level])}>{levelLabel[match.level]}</span>}
                </div>
                {startup.one_liner && <p className="mt-0.5 line-clamp-2 text-sm text-ink-muted">{startup.one_liner}</p>}
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {startup.startup_jobs.length > 0 && <Chip className="bg-verified-soft text-verified">{startup.startup_jobs.length} open {startup.startup_jobs.length === 1 ? 'role' : 'roles'}</Chip>}
                  {startup.city && <Chip>{startup.city}</Chip>}
                  {startup.industry && <Chip>{startup.industry}</Chip>}
                  {startup.backers.map((backer) => <Chip key={backer}>{backer}{backer === 'Y Combinator' && startup.batch ? ` ${startup.batch}` : ''}</Chip>)}
                  {startup.team_size ? <Chip>{startup.team_size} people</Chip> : null}
                </div>
                {startup.startup_founders.length > 0 && <p className="mt-2 truncate text-xs text-ink-muted">Founders: {startup.startup_founders.map((founder) => founder.full_name).join(', ')}</p>}
                {match.reasons.length > 0 && (
                  <ul className="mt-3 space-y-1 text-[13px]">
                    {match.reasons.slice(0, 3).map((reason) => (
                      <li key={reason} className="flex gap-1.5"><Check className="mt-0.5 size-3.5 shrink-0 text-verified" aria-hidden /><span>{reason}</span></li>
                    ))}
                  </ul>
                )}
              </div>
              <ArrowUpRight className="hidden size-4 shrink-0 text-ink-subtle transition-colors group-hover:text-ink sm:block" aria-hidden />
            </div>
          </Link>
        ))}
        {ranked.length > shown && <div className="pt-2 text-center"><Button variant="secondary" onClick={() => setShown((n) => n + PAGE)}>Show more ({ranked.length - shown} left)</Button></div>}
      </section>
      <p className="mt-10 text-xs text-ink-subtle">Sources: Y Combinator’s public company directory and each company’s own public job board. Refreshed every 10 minutes.</p>
    </main>
  )
}
