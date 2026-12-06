import { AlertTriangle, ExternalLink } from 'lucide-react'
import type { Resume, ResumeDate } from '@shared/resume/schema.ts'
import { dateIssueText, sectionDefs } from '@/components/onboarding/ResumeEditor'

function span(start: ResumeDate | null, end: ResumeDate | null) {
  return [start?.text, end?.text].filter(Boolean).join(' – ')
}

function Issue({ date }: { date: ResumeDate | null }) {
  if (!date?.issue) return null
  return <span className="ml-2 inline-flex items-center gap-1 text-xs text-risky"><AlertTriangle className="size-3" aria-hidden />{dateIssueText[date.issue]}</span>
}

/** The saved resume, read-only. Every section, nothing hidden. */
export function ResumeView({ resume }: { resume: Resume }) {
  const b = resume.basics
  return (
    <div className="space-y-8">
      <section aria-label="Contact">
        <p className="text-sm text-ink-muted">{[b.headline, b.location].filter(Boolean).join(' · ')}</p>
        <p className="mt-1 text-sm">{[b.email, b.phone].filter(Boolean).join(' · ')}</p>
        {b.links.length > 0 && (
          <ul className="mt-2 flex flex-wrap gap-2">
            {b.links.map((link) => (
              <li key={link.id}>
                <a href={link.url} target="_blank" rel="noopener noreferrer nofollow" className="inline-flex items-center gap-1 rounded-full border border-line-strong px-2.5 py-1 text-xs hover:bg-surface">
                  {link.label ?? link.url.replace(/^https:\/\/(www\.)?/, '')} <ExternalLink className="size-3" aria-hidden />
                </a>
              </li>
            ))}
          </ul>
        )}
        {b.summary && <p className="mt-3 whitespace-pre-line text-[15px] leading-relaxed">{b.summary}</p>}
      </section>
      {sectionDefs.map((def) => {
        const entries = resume[def.key] as unknown as Record<string, unknown>[]
        if (!entries.length) return null
        return (
          <section key={def.key} aria-labelledby={`resume-${def.key}`}>
            <h2 id={`resume-${def.key}`} className="mb-3 text-xs font-semibold uppercase tracking-wide text-ink-muted">{def.title}</h2>
            <ul className="space-y-4">
              {entries.map((entry) => {
                const start = (entry.start ?? null) as ResumeDate | null
                const end = (entry.end ?? null) as ResumeDate | null
                const date = (entry.date ?? null) as ResumeDate | null
                const lists = def.lists.filter((list) => (entry[list.key] as string[]).length)
                return (
                  <li key={entry.id as string}>
                    <div className="flex flex-wrap items-baseline justify-between gap-x-4">
                      <p className="font-medium">{def.title_of(entry as never) || 'Untitled'}</p>
                      <p className="text-sm text-ink-muted">{span(start, end) || date?.text}<Issue date={start} /><Issue date={end} /><Issue date={date} /></p>
                    </div>
                    {lists.map((list) => list.comma
                      ? <p key={list.key} className="mt-1 text-sm text-ink-muted">{(entry[list.key] as string[]).join(', ')}</p>
                      : <ul key={list.key} className="mt-1.5 list-disc space-y-1 pl-5 text-sm leading-relaxed">{(entry[list.key] as string[]).map((item) => <li key={item}>{item}</li>)}</ul>)}
                  </li>
                )
              })}
            </ul>
          </section>
        )
      })}
      {resume.interests.length > 0 && (
        <section aria-labelledby="resume-interests">
          <h2 id="resume-interests" className="mb-2 text-xs font-semibold uppercase tracking-wide text-ink-muted">Interests</h2>
          <p className="text-sm">{resume.interests.join(', ')}</p>
        </section>
      )}
    </div>
  )
}
