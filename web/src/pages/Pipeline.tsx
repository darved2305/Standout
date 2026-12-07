import { useEffect, useMemo } from 'react'
import { CalendarClock } from 'lucide-react'
import { Link } from 'react-router'
import { Button, ButtonLink } from '@/components/ui/Button'
import { StatusBadge } from '@/components/ui/Pill'
import { CompanyLogo } from '@/components/startups/CompanyLogo'
import { stages, useOutreach, type Outreach } from '@/lib/outreach/data'
import { ago } from '@/lib/startups/match'

const overdue = (row: Outreach) => !!row.next_action_due && !['won', 'closed'].includes(row.stage) && row.next_action_due < new Date().toISOString().slice(0, 10)

export default function Pipeline() {
  const { rows, error, reload } = useOutreach()
  useEffect(() => { document.title = 'Pipeline | Standout' }, [])
  const byStage = useMemo(() => Object.fromEntries(stages.map((s) => [s.id, (rows ?? []).filter((row) => row.stage === s.id)])), [rows])
  const sent = (rows ?? []).filter((row) => row.stage !== 'draft').length
  const answered = (rows ?? []).filter((row) => ['replied', 'call', 'won'].includes(row.stage)).length

  return (
    <main className="mx-auto max-w-[1400px] px-5 pb-20 pt-10 sm:px-8 sm:pt-14">
      <h1 className="display text-4xl leading-[1.08] sm:text-5xl">Pipeline</h1>
      <p className="mt-3 max-w-2xl text-[15px] text-ink-muted">Everyone you’ve written to, and what happened next.{sent > 0 && ` ${answered} of ${sent} sent have replied.`}</p>

      {error && <div role="alert" className="mt-8 rounded-2xl border border-line-strong bg-canvas p-6 text-sm"><p className="font-medium">We couldn’t load your pipeline.</p><Button className="mt-4" size="sm" onClick={reload}>Try again</Button></div>}
      {!error && !rows && <div className="mt-8 h-64 animate-pulse rounded-2xl border border-line-strong bg-canvas" />}
      {rows && rows.length === 0 && (
        <div className="mt-8 rounded-2xl border border-dashed border-line-strong bg-canvas p-10 text-center">
          <p className="font-medium">Nothing here yet</p>
          <p className="mx-auto mt-1 max-w-sm text-sm text-ink-muted">Open a startup, pick a founder and write your first email. It will show up here.</p>
          <ButtonLink to="/app" className="mt-5">Find startups</ButtonLink>
        </div>
      )}
      {rows && rows.length > 0 && (
        <div className="mt-8 grid gap-4 overflow-x-auto pb-4 [grid-template-columns:repeat(6,minmax(240px,1fr))]">
          {stages.map((stage) => (
            <section key={stage.id} aria-label={stage.label} className="min-w-0">
              <h2 className="flex items-center justify-between text-sm font-semibold">{stage.label}<span className="rounded-md bg-surface px-1.5 text-xs font-medium text-ink-muted">{byStage[stage.id].length}</span></h2>
              <p className="mb-3 text-xs text-ink-subtle">{stage.hint}</p>
              <ul className="space-y-2.5">
                {byStage[stage.id].map((row) => (
                  <li key={row.id}>
                    <Link to={`/app/outreach/${row.id}`} className="block rounded-xl border border-line-strong bg-canvas p-3 shadow-soft transition-shadow hover:shadow-card">
                      <div className="flex items-center gap-2.5">
                        <CompanyLogo name={row.startups?.name ?? '?'} src={row.startups?.logo_url ?? null} className="size-8 rounded-lg" />
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium">{row.startup_founders?.full_name}</p>
                          <p className="truncate text-xs text-ink-muted">{row.startups?.name}</p>
                        </div>
                      </div>
                      <p className="mt-2 line-clamp-2 text-[13px] text-ink-muted">{row.subject || 'No subject yet'}</p>
                      <div className="mt-2 flex flex-wrap items-center gap-1.5">
                        {row.to_status && <StatusBadge status={row.to_status} />}
                        <span className="text-[11px] text-ink-subtle">{ago(row.updated_at)}</span>
                      </div>
                      {row.next_action && (
                        <p className={`mt-2 flex items-start gap-1 text-xs ${overdue(row) ? 'font-medium text-invalid' : 'text-ink-muted'}`}>
                          <CalendarClock className="mt-0.5 size-3.5 shrink-0" aria-hidden /> <span>{row.next_action}{row.next_action_due ? ` · ${row.next_action_due}` : ''}{overdue(row) ? ' (overdue)' : ''}</span>
                        </p>
                      )}
                    </Link>
                    {['replied', 'call'].includes(row.stage) && <Link to={`/app/outreach/${row.id}/call`} className="mt-1.5 flex h-8 items-center justify-center rounded-lg border border-line-strong text-xs font-medium hover:bg-surface">Prepare for the call</Link>}
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </main>
  )
}
