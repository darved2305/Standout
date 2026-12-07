import type { ReactNode } from 'react'
import { AlertTriangle, ArrowUpRight, FileJson, ShieldCheck } from 'lucide-react'
import { sectionTitles, type Block, type PublicProfile } from '@shared/profile/public.ts'
import type { DateIssue, ResumeDate } from '@shared/resume/schema.ts'
import { Chip } from '@/components/ui/Pill'

const issueText: Record<DateIssue, string> = {
  unreadable: 'date unclear', invalid_month: 'invalid month', invalid_day: 'invalid day',
  implausible_year: 'year looks wrong', in_future: 'in the future', end_before_start: 'ends before it starts',
}

const span = (start: ResumeDate | null, end: ResumeDate | null) => [start?.text, end?.text].filter(Boolean).join(' – ')
const shortUrl = (url: string) => url.replace(/^https?:\/\/(www\.)?/i, '').replace(/\/$/, '')

function Dates({ start, end }: { start: ResumeDate | null; end: ResumeDate | null }) {
  const flagged = [start, end].filter((date) => date?.issue)
  if (!start && !end) return null
  return (
    <p className="text-sm text-ink-muted">
      {span(start, end)}
      {flagged.map((date) => <span key={date!.text} className="ml-2 inline-flex items-center gap-1 text-xs text-risky"><AlertTriangle className="size-3" aria-hidden />{issueText[date!.issue!]}</span>)}
    </p>
  )
}

function Bullets({ items }: { items: string[] }) {
  if (!items.length) return null
  return <ul className="mt-2 list-disc space-y-1 pl-5 text-[15px] leading-relaxed">{items.map((item) => <li key={item}>{item}</li>)}</ul>
}

function Section({ id, title, block, children }: { id: string; title: string; block: Block<unknown>; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="rounded-3xl border border-line-strong bg-canvas p-5 shadow-soft sm:p-7">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <h2 id={id} className="text-xs font-semibold uppercase tracking-wide text-ink-muted">{title}</h2>
        {block.basis === 'resume' && <span className="inline-flex items-center gap-1 text-xs text-verified"><ShieldCheck className="size-3.5" aria-hidden /> Matches the resume file</span>}
      </div>
      {block.notes.length > 0 && (
        <div role="note" className="mt-3 flex items-start gap-2 rounded-xl bg-risky-soft px-3 py-2 text-[13px] leading-snug">
          <AlertTriangle className="mt-0.5 size-3.5 shrink-0 text-risky" aria-hidden />
          <p>{block.notes.join(' ')}</p>
        </div>
      )}
      <div className="mt-4">{children}</div>
    </section>
  )
}

function Entries({ children }: { children: ReactNode }) {
  return <ul className="divide-y divide-line">{children}</ul>
}

/** The public page, as a founder sees it. Also used for the student's own preview. */
export function PublicProfileView({ profile, jsonHref }: { profile: PublicProfile; jsonHref: string | null }) {
  const { education, experience, projects, skills, links } = profile.sections
  const empty = !education && !experience && !projects && !skills && !links
  return (
    <article className="mx-auto w-full max-w-2xl">
      <header>
        <h1 className="display break-words text-4xl leading-[1.08] sm:text-5xl">{profile.name}</h1>
        {profile.direction && <p className="mt-3 text-lg leading-snug text-ink-muted">{profile.direction}</p>}
        {links && (
          <ul aria-label="Links" className="mt-5 flex flex-wrap gap-2">
            {links.items.map((link) => (
              <li key={link.url}>
                <a href={link.url} target="_blank" rel="noopener noreferrer nofollow" className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-line-strong bg-canvas px-3.5 text-sm font-medium shadow-soft hover:bg-surface">
                  {link.label ?? shortUrl(link.url)} <ArrowUpRight className="size-3.5" aria-hidden />
                </a>
              </li>
            ))}
          </ul>
        )}
        {links && links.basis !== 'resume' && <p className="mt-2 text-xs text-risky">{links.notes.join(' ')}</p>}
      </header>

      <div className="mt-8 space-y-4">
        {empty && <p className="rounded-3xl border border-line-strong bg-canvas p-6 text-sm text-ink-muted">{profile.name} hasn’t shared anything else here yet.</p>}

        {projects && (
          <Section id="projects" title={sectionTitles.projects} block={projects}>
            <Entries>
              {projects.items.map((project, index) => (
                <li key={`${project.name}-${index}`} className="py-5 first:pt-0 last:pb-0">
                  <h3 className="text-[17px] font-semibold leading-snug [overflow-wrap:anywhere]">{project.name ?? 'Untitled project'}</h3>
                  {project.role && <p className="text-sm text-ink-muted">{project.role}</p>}
                  <Dates start={project.start} end={project.end} />
                  <Bullets items={project.highlights} />
                  {project.technologies.length > 0 && <ul aria-label="Technologies" className="mt-3 flex flex-wrap gap-1.5">{project.technologies.map((tech) => <li key={tech}><Chip>{tech}</Chip></li>)}</ul>}
                  {project.url && (
                    <a href={project.url} target="_blank" rel="noopener noreferrer nofollow" className="mt-3 inline-flex min-h-10 items-center gap-1.5 break-all rounded-lg border border-line-strong px-3 text-sm font-medium hover:bg-surface">
                      {shortUrl(project.url)} <ArrowUpRight className="size-3.5 shrink-0" aria-hidden />
                    </a>
                  )}
                </li>
              ))}
            </Entries>
          </Section>
        )}

        {experience && (
          <Section id="experience" title={sectionTitles.experience} block={experience}>
            <Entries>
              {experience.items.map((job, index) => (
                <li key={`${job.organization}-${index}`} className="py-5 first:pt-0 last:pb-0">
                  <h3 className="text-[17px] font-semibold leading-snug">{job.title ?? job.organization}</h3>
                  {job.title && job.organization && <p className="text-sm text-ink-muted">{job.organization}</p>}
                  <Dates start={job.start} end={job.end} />
                  <Bullets items={job.highlights} />
                </li>
              ))}
            </Entries>
          </Section>
        )}

        {education && (
          <Section id="education" title={sectionTitles.education} block={education}>
            <Entries>
              {education.items.map((school, index) => (
                <li key={`${school.institution}-${index}`} className="py-5 first:pt-0 last:pb-0">
                  <h3 className="text-[17px] font-semibold leading-snug">{school.institution ?? school.degree}</h3>
                  {school.institution && (school.degree || school.field) && <p className="text-sm text-ink-muted">{[school.degree, school.field].filter(Boolean).join(', ')}</p>}
                  {school.grade && <p className="text-sm text-ink-muted">{school.grade}</p>}
                  <Dates start={school.start} end={school.end} />
                  <Bullets items={school.details} />
                </li>
              ))}
            </Entries>
          </Section>
        )}

        {skills && (
          <Section id="skills" title={sectionTitles.skills} block={skills}>
            <dl className="space-y-3">
              {skills.items.map((group, index) => (
                <div key={`${group.category}-${index}`}>
                  {group.category && <dt className="text-sm font-medium">{group.category}</dt>}
                  <dd className="mt-1.5 flex flex-wrap gap-1.5">{group.items.map((skill) => <Chip key={skill}>{skill}</Chip>)}</dd>
                </div>
              ))}
            </dl>
          </Section>
        )}
      </div>

      <footer className="mt-10 space-y-2 text-xs leading-relaxed text-ink-muted">
        <p>Shared by {profile.name}. Contact details are not on this page.</p>
        {jsonHref && (
          <p>
            For hiring tools:{' '}
            <a href={jsonHref} rel="alternate" className="inline-flex items-center gap-1 font-medium text-ink underline underline-offset-2"><FileJson className="size-3.5" aria-hidden /> this profile as JSON</a>
            {' '}(schema.org Person)
          </p>
        )}
      </footer>
    </article>
  )
}
