import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { loadContactSummary, type ContactSummary } from '@/lib/outreach/contact'

/** Live counts for the Data page: who opted out, and who has heard from as many students as we allow. */
export function ContactStats() {
  const [summary, setSummary] = useState<ContactSummary | null | undefined>(undefined)
  useEffect(() => { let active = true; void loadContactSummary().then((s) => { if (active) setSummary(s) }); return () => { active = false } }, [])

  return (
    <section className="mt-8 rounded-2xl border border-line-strong bg-canvas p-5" aria-labelledby="protect">
      <h2 id="protect" className="text-sm font-semibold">Protecting founders</h2>
      {summary === undefined && <div className="mt-3 h-20 animate-pulse rounded-xl bg-surface" />}
      {summary === null && <p role="alert" className="mt-2 text-sm text-ink-muted">We couldn’t load these numbers. Reload to try again.</p>}
      {summary && (
        <>
          <p className="mt-1 text-sm text-ink-muted">No founder hears from more than {summary.max_students} different students in {summary.window_days} days, and anyone can <Link to="/opt-out" className="font-medium text-ink underline">opt out</Link> without an account. Both rules are checked on the server before a draft or a send.</p>
          <dl className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              ['Opted-out addresses', summary.emails],
              ['Opted-out company domains', summary.domains],
              ['Founders we won’t contact', summary.founders_suppressed],
              [`Founders at the limit`, summary.founders_at_limit],
            ].map(([label, value]) => (
              <div key={label} className="rounded-xl bg-surface p-3"><dt className="text-xs font-medium text-ink-muted">{label}</dt><dd className="display mt-1 text-2xl">{value}</dd></div>
            ))}
          </dl>
          <p className="mt-3 text-xs text-ink-subtle">{summary.founders_contacted} {summary.founders_contacted === 1 ? 'founder has' : 'founders have'} been written to in the last {summary.window_days} days. Counts only: no names, and no student is identified.</p>
        </>
      )}
    </section>
  )
}
