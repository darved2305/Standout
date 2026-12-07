import { clip, norm } from '../outreach/compose.ts'
import type { Resume } from '../resume/schema.ts'

/**
 * Everything a brief or a practice call may say comes from here: numbered
 * sources about the founder and company, and numbered lines from the student's
 * resume. The model cites ids; the page shows the real text behind each id.
 */

export type Source = { id: string; label: string; text: string }
export type Line = { id: string; entry: string; text: string }
export type Evidence = { sources: Source[]; lines: Line[]; resumeOnly: Source[]; names: string[]; student: string }

export type CallInput = {
  display_name: string
  resume: Resume | null
  founder: { full_name: string; title: string | null; bio: string | null }
  startup: { name: string; one_liner: string | null; description: string | null; industry: string | null; city: string | null }
  jobs: { title: string; skills: string[]; role: string | null; min_experience: string | null; location: string | null }[]
  reply: string
}

const text = (value: string | null | undefined) => (typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : '')

export function buildEvidence(input: CallInput): Evidence {
  const sources: Source[] = []
  const add = (id: string, label: string, body: string) => { if (body) sources.push({ id, label, text: clip(body, 700) }) }
  const { founder, startup } = input
  if (text(founder.title)) add('t1', 'Founder title', `${founder.full_name} is ${text(founder.title)} of ${startup.name}`)
  add('b1', 'Founder bio', text(founder.bio))
  add('c1', 'Company page', text(startup.one_liner))
  const about = text(startup.description)
  if (about && about !== text(startup.one_liner)) add('c2', 'Company page', about)
  input.jobs.slice(0, 6).forEach((job, i) => {
    const parts = [text(job.title), text(job.role), job.skills.length ? `Skills asked for: ${job.skills.join(', ')}` : '', text(job.min_experience) && `Experience: ${text(job.min_experience)}`, text(job.location) && `Location: ${text(job.location)}`]
    add(`j${i + 1}`, `Open role: ${text(job.title)}`, parts.filter(Boolean).join('. '))
  })
  add('p1', 'Their reply', text(input.reply))

  const lines: Line[] = []
  const r = input.resume
  const entry = (name: string, header: string, highlights: string[]) => {
    const found = highlights.map(text).filter(Boolean)
    if (!found.length) lines.push({ id: `L${lines.length + 1}`, entry: name, text: clip(header, 300) })
    for (const highlight of found.slice(0, 4)) lines.push({ id: `L${lines.length + 1}`, entry: name, text: clip(highlight, 300) })
  }
  for (const job of r?.experience ?? []) {
    const org = text(job.organization)
    if (org) entry(`${text(job.title) || 'Worked'} at ${org}`, `${text(job.title) || 'Worked'} at ${org}`, job.highlights)
  }
  for (const project of r?.projects ?? []) {
    const name = text(project.name)
    if (name) entry(`Project: ${name}`, `Built ${name}${project.technologies.length ? ` using ${project.technologies.slice(0, 6).join(', ')}` : ''}`, project.highlights)
  }

  const resumeOnly: Source[] = []
  const skills = (r?.skills ?? []).flatMap((group) => group.items).map(text).filter(Boolean)
  if (skills.length) resumeOnly.push({ id: 'k1', label: 'Your resume · Skills', text: clip(skills.join(', '), 500) })
  const school = (r?.education ?? []).find((e) => text(e.institution))
  if (school) resumeOnly.push({ id: 'd1', label: 'Your resume · Education', text: `${text(school.degree) || 'Studying'}${text(school.field) ? ` in ${text(school.field)}` : ''} at ${text(school.institution)}` })

  return { sources, lines, resumeOnly, names: [input.display_name, founder.full_name, startup.name, startup.industry ?? '', startup.city ?? ''], student: input.display_name }
}

export const entries = (evidence: Evidence) => [...new Set(evidence.lines.map((line) => line.entry))]

/** The evidence as the model reads it. */
export function render(evidence: Evidence): string {
  const list = (items: Source[]) => items.map((s) => `[${s.id}] ${s.label}: ${s.text}`).join('\n')
  const grouped = entries(evidence).map((name) => `${name}\n${evidence.lines.filter((l) => l.entry === name).map((l) => `  [${l.id}] ${l.text}`).join('\n')}`).join('\n')
  return `ABOUT THEM\n${list(evidence.sources) || '(nothing)'}\n\nSTUDENT'S RESUME (${evidence.student})\n${grouped || '(no projects or jobs)'}${evidence.resumeOnly.length ? `\n${list(evidence.resumeOnly)}` : ''}`
}

/** Everything the evidence says, normalised, for checking claims against. */
export function corpusOf(evidence: Evidence, extra: string[] = []) {
  const all = norm([...evidence.sources.map((s) => `${s.label} ${s.text}`), ...evidence.lines.map((l) => `${l.entry} ${l.text}`), ...evidence.resumeOnly.map((s) => s.text), ...evidence.names, ...extra].join(' '))
  const tokens = new Set(all.split(' '))
  return { norm: all, tokens, stems: new Set([...tokens].map((t) => t.slice(0, 5))) }
}
export type Corpus = ReturnType<typeof corpusOf>
