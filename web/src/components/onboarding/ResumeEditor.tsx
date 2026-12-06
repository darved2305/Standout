import { useEffect, useLayoutEffect, useRef, useState, type ReactNode, type TextareaHTMLAttributes } from 'react'
import { AlertTriangle, ChevronRight, Plus, Trash2, X } from 'lucide-react'
import { linkKind, normalizeUrl } from '@shared/resume/contacts.ts'
import { parseResumeDate, parseSpan } from '@shared/resume/dates.ts'
import { LIMITS, type DateIssue, type Resume, type ResumeDate, type ResumeSection } from '@shared/resume/schema.ts'
import { Button } from '@/components/ui/Button'
import { cn } from '@/lib/cn'

/* Section definitions --------------------------------------------------------- */

type Entry = Record<string, unknown> & { id: string }
type Field = { key: string; label: string; max: number; placeholder?: string }
type List = { key: string; label: string; maxItems: number; itemMax: number; comma?: boolean; hint?: string }
type SectionDef = {
  key: ResumeSection
  title: string
  noun: string
  fields: Field[]
  span?: boolean
  date?: boolean
  choice?: { key: string; label: string; options: Record<string, string> }
  lists: List[]
  maxEntries: number
  title_of: (entry: Entry) => string
}

const text = (value: unknown) => (typeof value === 'string' ? value : '')
const joined = (...values: unknown[]) => values.map(text).filter(Boolean).join(', ')

export const sectionDefs: SectionDef[] = [
  { key: 'experience', title: 'Experience', noun: 'role', maxEntries: LIMITS.experience, span: true,
    fields: [{ key: 'title', label: 'Role', max: 600 }, { key: 'organization', label: 'Company or organisation', max: 600 }, { key: 'location', label: 'Location', max: 160 }],
    choice: { key: 'employment_type', label: 'Type', options: { internship: 'Internship', full_time: 'Full-time', part_time: 'Part-time', contract: 'Contract', freelance: 'Freelance', apprenticeship: 'Apprenticeship', research: 'Research', other: 'Other' } },
    lists: [{ key: 'highlights', label: 'What you did', maxItems: LIMITS.highlights, itemMax: 600, hint: 'One point per line.' }],
    title_of: (e) => joined(e.title, e.organization) },
  { key: 'education', title: 'Education', noun: 'school', maxEntries: LIMITS.education, span: true,
    fields: [{ key: 'institution', label: 'School, college or institute', max: 600 }, { key: 'degree', label: 'Degree or course', max: 600 }, { key: 'field', label: 'Subject', max: 600 }, { key: 'grade', label: 'Grade', max: 80 }, { key: 'location', label: 'Location', max: 160 }],
    lists: [{ key: 'details', label: 'Details', maxItems: LIMITS.highlights, itemMax: 600, hint: 'One point per line.' }],
    title_of: (e) => joined(e.degree, e.institution) },
  { key: 'projects', title: 'Projects', noun: 'project', maxEntries: LIMITS.projects, span: true,
    fields: [{ key: 'name', label: 'Project', max: 600 }, { key: 'role', label: 'Your role', max: 600 }, { key: 'url', label: 'Link', max: 600, placeholder: 'https://' }],
    lists: [{ key: 'highlights', label: 'What it does', maxItems: LIMITS.highlights, itemMax: 600, hint: 'One point per line.' }, { key: 'technologies', label: 'Tools', maxItems: LIMITS.technologies, itemMax: 80, comma: true, hint: 'Separate with commas.' }],
    title_of: (e) => text(e.name) },
  { key: 'activities', title: 'Activities and leadership', noun: 'activity', maxEntries: LIMITS.activities, span: true,
    fields: [{ key: 'role', label: 'Role', max: 600 }, { key: 'organization', label: 'Club, society or organisation', max: 600 }],
    choice: { key: 'kind', label: 'Type', options: { leadership: 'Leadership', volunteering: 'Volunteering', club: 'Club or society', event: 'Event', other: 'Other' } },
    lists: [{ key: 'highlights', label: 'What you did', maxItems: LIMITS.highlights, itemMax: 600, hint: 'One point per line.' }],
    title_of: (e) => joined(e.role, e.organization) },
  { key: 'achievements', title: 'Awards and achievements', noun: 'award', maxEntries: LIMITS.achievements, date: true,
    fields: [{ key: 'title', label: 'Award or achievement', max: 600 }, { key: 'issuer', label: 'Given by', max: 600 }, { key: 'details', label: 'Details', max: 2000 }],
    lists: [], title_of: (e) => joined(e.title, e.issuer) },
  { key: 'certifications', title: 'Certifications', noun: 'certification', maxEntries: LIMITS.certifications, date: true,
    fields: [{ key: 'name', label: 'Certification', max: 600 }, { key: 'issuer', label: 'Issued by', max: 600 }, { key: 'url', label: 'Link', max: 600, placeholder: 'https://' }],
    lists: [], title_of: (e) => joined(e.name, e.issuer) },
  { key: 'publications', title: 'Publications', noun: 'publication', maxEntries: LIMITS.publications, date: true,
    fields: [{ key: 'title', label: 'Title', max: 600 }, { key: 'venue', label: 'Published in', max: 600 }, { key: 'url', label: 'Link', max: 600, placeholder: 'https://' }],
    lists: [], title_of: (e) => text(e.title) },
  { key: 'skills', title: 'Skills', noun: 'skill group', maxEntries: LIMITS.skillGroups,
    fields: [{ key: 'category', label: 'Group name', max: 80, placeholder: 'Optional' }],
    lists: [{ key: 'items', label: 'Skills', maxItems: LIMITS.skillsPerGroup, itemMax: 80, comma: true, hint: 'Separate with commas.' }],
    title_of: (e) => [text(e.category), (e.items as string[]).slice(0, 6).join(', ')].filter(Boolean).join(': ') },
  { key: 'languages', title: 'Languages', noun: 'language', maxEntries: LIMITS.languages,
    fields: [{ key: 'language', label: 'Language', max: 60 }, { key: 'proficiency', label: 'Level', max: 80, placeholder: 'Optional' }],
    lists: [], title_of: (e) => joined(e.language, e.proficiency) },
  { key: 'other', title: 'Other details', noun: 'group', maxEntries: LIMITS.other,
    fields: [{ key: 'heading', label: 'Heading', max: 120, placeholder: 'Optional' }],
    lists: [{ key: 'items', label: 'Lines', maxItems: LIMITS.otherItems, itemMax: 600, hint: 'One per line.' }],
    title_of: (e) => [text(e.heading), (e.items as string[])[0]].filter(Boolean).join(': ') },
]

function blank(def: SectionDef): Entry {
  const entry: Entry = { id: crypto.randomUUID() }
  for (const field of def.fields) entry[field.key] = null
  for (const list of def.lists) entry[list.key] = []
  if (def.span) { entry.start = null; entry.end = null }
  if (def.date) entry.date = null
  if (def.choice) entry[def.choice.key] = 'other'
  if (def.key === 'languages') entry.language = ''
  return entry
}

export const dateIssueText: Record<DateIssue, string> = {
  unreadable: 'We couldn’t read this date.',
  invalid_month: 'That month doesn’t exist.',
  invalid_day: 'That day doesn’t exist in that month.',
  implausible_year: 'This year looks wrong.',
  in_future: 'This date is in the future.',
  end_before_start: 'This ends before it starts.',
}

function dateIssues(entries: Entry[]): number {
  let count = 0
  for (const entry of entries) for (const key of ['start', 'end', 'date']) if ((entry[key] as ResumeDate | null)?.issue) count++
  return count
}

/* Clean-up before saving: trim, drop empty values and empty entries. */
function tidy(def: SectionDef, entries: Entry[]): Entry[] {
  return entries.map((entry) => {
    const out: Entry = { ...entry }
    for (const field of def.fields) {
      const value = text(entry[field.key]).replace(/\s+/g, ' ').trim().slice(0, field.max)
      out[field.key] = value || (def.key === 'languages' && field.key === 'language' ? '' : null)
    }
    for (const list of def.lists) {
      out[list.key] = (entry[list.key] as string[]).map((item) => item.replace(/\s+/g, ' ').trim().slice(0, list.itemMax)).filter(Boolean).slice(0, list.maxItems)
    }
    return out
  }).filter((entry) => def.key === 'languages' ? Boolean(entry.language)
    : def.key === 'skills' || def.key === 'other' ? (entry.items as string[]).length > 0
      : [...def.fields.map((field) => entry[field.key]), ...def.lists.map((list) => (entry[list.key] as string[]).length || null), entry.start, entry.end, entry.date].some(Boolean))
}

/* Inputs ------------------------------------------------------------------------- */

const inputClass = 'h-10 w-full rounded-lg border border-line-strong bg-canvas px-3 text-base outline-none focus:border-ink focus:ring-2 focus:ring-ink/10 sm:text-sm'
const areaClass = 'block w-full resize-none overflow-hidden rounded-lg border border-line-strong bg-canvas px-3 py-2 text-base leading-relaxed outline-none focus:border-ink focus:ring-2 focus:ring-ink/10 sm:text-sm'

/** A textarea that grows with its text, so nothing is ever clipped or scrolled inside it. */
function AutoTextarea({ className, value, ...props }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const ref = useRef<HTMLTextAreaElement>(null)
  useLayoutEffect(() => {
    const node = ref.current
    if (!node) return
    node.style.height = 'auto'
    node.style.height = `${node.scrollHeight + 2}px`
  }, [value])
  return <textarea ref={ref} rows={2} value={value} className={cn(areaClass, className)} {...props} />
}

function Labeled({ label, hint, children, error }: { label: string; hint?: string; children: ReactNode; error?: string | null }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-[13px] font-medium">{label}{hint && <span className="ml-1.5 font-normal text-ink-muted">{hint}</span>}</span>
      {children}
      {error && <span className="mt-1 flex items-center gap-1 text-xs text-invalid"><AlertTriangle className="size-3" aria-hidden /> {error}</span>}
    </label>
  )
}

function EntryEditor({ def, entry, onChange, onRemove, index }: { def: SectionDef; entry: Entry; index: number; onChange: (entry: Entry) => void; onRemove: () => void }) {
  const [listText, setListText] = useState<Record<string, string>>(() =>
    Object.fromEntries(def.lists.map((list) => [list.key, (entry[list.key] as string[]).join(list.comma ? ', ' : '\n')])))
  const start = entry.start as ResumeDate | null
  const end = entry.end as ResumeDate | null
  const date = entry.date as ResumeDate | null

  function setSpan(startText: string, endText: string) {
    const span = parseSpan(startText.trim() || null, endText.trim() || null)
    onChange({ ...entry, start: span.start, end: span.end })
  }

  return (
    <fieldset className="space-y-3 rounded-2xl border border-line-strong p-4">
      <legend className="sr-only">{`${def.noun} ${index + 1}`}</legend>
      <div className="grid gap-3 sm:grid-cols-2">
        {def.fields.map((field) => (
          <div key={field.key} className={cn(field.max > 600 && 'sm:col-span-2')}>
            <Labeled label={field.label}>
              {field.max > 600
                ? <AutoTextarea maxLength={field.max} value={text(entry[field.key])} placeholder={field.placeholder} onChange={(event) => onChange({ ...entry, [field.key]: event.target.value })} />
                : <input maxLength={field.max} value={text(entry[field.key])} placeholder={field.placeholder} onChange={(event) => onChange({ ...entry, [field.key]: event.target.value })} className={inputClass} />}
            </Labeled>
          </div>
        ))}
        {def.choice && (
          <Labeled label={def.choice.label}>
            <select value={text(entry[def.choice.key])} onChange={(event) => onChange({ ...entry, [def.choice!.key]: event.target.value })} className={inputClass}>
              {Object.entries(def.choice.options).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </Labeled>
        )}
        {def.span && (
          <>
            <Labeled label="Start" error={start?.issue ? dateIssueText[start.issue] : null}>
              <input maxLength={60} value={start?.text ?? ''} placeholder="e.g. Jun 2024" onChange={(event) => setSpan(event.target.value, end?.text ?? '')} className={inputClass} />
            </Labeled>
            <Labeled label="End" error={end?.issue ? dateIssueText[end.issue] : null}>
              <input maxLength={60} value={end?.text ?? ''} placeholder="e.g. Present" onChange={(event) => setSpan(start?.text ?? '', event.target.value)} className={inputClass} />
            </Labeled>
          </>
        )}
        {def.date && (
          <Labeled label="Date" error={date?.issue ? dateIssueText[date.issue] : null}>
            <input maxLength={60} value={date?.text ?? ''} placeholder="e.g. Mar 2025" onChange={(event) => onChange({ ...entry, date: parseResumeDate(event.target.value.trim() || null) })} className={inputClass} />
          </Labeled>
        )}
      </div>
      {def.lists.map((list) => (
        <Labeled key={list.key} label={list.label} hint={list.hint}>
          {list.comma
            ? <input value={listText[list.key]} onChange={(event) => {
                setListText({ ...listText, [list.key]: event.target.value })
                onChange({ ...entry, [list.key]: event.target.value.split(',').map((item) => item.trim()).filter(Boolean) })
              }} className={inputClass} />
            : <AutoTextarea value={listText[list.key]} onChange={(event) => {
                setListText({ ...listText, [list.key]: event.target.value })
                onChange({ ...entry, [list.key]: event.target.value.split('\n').map((item) => item.trim()).filter(Boolean) })
              }} />}
        </Labeled>
      ))}
      <button type="button" onClick={onRemove} className="flex items-center gap-1.5 text-[13px] font-medium text-ink-muted hover:text-invalid">
        <Trash2 className="size-3.5" aria-hidden /> Remove this {def.noun}
      </button>
    </fieldset>
  )
}

/* Dialog ------------------------------------------------------------------------- */

function EditorDialog({ title, onClose, onSave, children, footer }: { title: string; onClose: () => void; onSave: () => void; children: ReactNode; footer?: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  // The page behind the panel must not scroll while it is open.
  useEffect(() => {
    const root = document.documentElement
    const previous = root.style.overflow
    root.style.overflow = 'hidden'
    return () => { root.style.overflow = previous }
  }, [])
  return (
    <dialog ref={(node) => { ref.current = node; if (node && !node.open) node.showModal() }} onCancel={(event) => { event.preventDefault(); onClose() }}
      aria-labelledby="resume-editor-title"
      className="fixed inset-y-0 left-auto right-0 m-0 h-dvh max-h-none w-full max-w-[600px] overflow-hidden border-0 bg-canvas p-0 text-ink shadow-float backdrop:bg-black/40 sm:rounded-l-3xl">
      <div className="flex h-full min-h-0 flex-col">
        <header className="flex shrink-0 items-center justify-between border-b border-line px-5 py-4">
          <h2 id="resume-editor-title" className="text-lg font-semibold">{title}</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="grid size-9 place-items-center rounded-lg hover:bg-surface"><X className="size-4" /></button>
        </header>
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain px-5 py-5">{children}</div>
        <footer className="flex shrink-0 items-center justify-between gap-2 border-t border-line bg-canvas px-5 py-3">
          <div>{footer}</div>
          <div className="flex gap-2">
            <Button variant="ghost" onClick={onClose}>Cancel</Button>
            <Button onClick={onSave}>Save</Button>
          </div>
        </footer>
      </div>
    </dialog>
  )
}

function SectionDialog({ def, entries: initial, onClose, onSave }: { def: SectionDef; entries: Entry[]; onClose: () => void; onSave: (entries: Entry[]) => void }) {
  const [entries, setEntries] = useState<Entry[]>(() => initial.length ? structuredClone(initial) : [blank(def)])
  return (
    <EditorDialog title={def.title} onClose={onClose} onSave={() => onSave(tidy(def, entries))}
      footer={entries.length < def.maxEntries && <Button variant="ghost" onClick={() => setEntries([...entries, blank(def)])}><Plus className="size-4" aria-hidden /> Add {def.noun}</Button>}>
      {entries.map((entry, i) => (
        <EntryEditor key={entry.id} def={def} entry={entry} index={i}
          onChange={(next) => setEntries(entries.map((item) => item.id === entry.id ? next : item))}
          onRemove={() => setEntries(entries.filter((item) => item.id !== entry.id))} />
      ))}
      {entries.length === 0 && <p className="text-sm text-ink-muted">Nothing here. Add a {def.noun}, or save to leave this section empty.</p>}
    </EditorDialog>
  )
}

function BasicsDialog({ resume, onClose, onSave }: { resume: Resume; onClose: () => void; onSave: (resume: Resume) => void }) {
  const [basics, setBasics] = useState(() => ({ ...resume.basics }))
  const [links, setLinks] = useState(() => resume.basics.links.map((link) => link.url).join('\n'))
  const [interests, setInterests] = useState(() => resume.interests.join(', '))
  const set = (key: keyof typeof basics) => (event: { target: { value: string } }) => setBasics({ ...basics, [key]: event.target.value })
  const value = (key: keyof typeof basics) => text(basics[key])

  function save() {
    const clean = (input: unknown, max: number) => text(input).replace(/\s+/g, ' ').trim().slice(0, max) || null
    const urls = [...new Set(links.split('\n').map((line) => normalizeUrl(line.trim())).filter((url): url is string => Boolean(url) && url!.length <= 600))].slice(0, LIMITS.links)
    const existing = new Map(resume.basics.links.map((link) => [link.url, link]))
    onSave({
      ...resume,
      basics: {
        name: clean(basics.name, 120), headline: clean(basics.headline, 600), email: clean(basics.email, 254)?.toLowerCase() ?? null,
        phone: clean(basics.phone, 40), location: clean(basics.location, 160), summary: text(basics.summary).trim().slice(0, 2000) || null,
        links: urls.map((url) => existing.get(url) ?? { id: crypto.randomUUID(), label: null, url, kind: linkKind(url) }),
      },
      interests: interests.split(',').map((item) => item.trim().slice(0, 120)).filter(Boolean).slice(0, LIMITS.interests),
    })
  }

  return (
    <EditorDialog title="Contact and summary" onClose={onClose} onSave={save}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Labeled label="Name on your resume"><input maxLength={120} value={value('name')} onChange={set('name')} className={inputClass} /></Labeled>
        <Labeled label="Headline"><input maxLength={600} value={value('headline')} onChange={set('headline')} placeholder="e.g. Final-year CS student" className={inputClass} /></Labeled>
        <Labeled label="Email"><input type="email" maxLength={254} value={value('email')} onChange={set('email')} className={inputClass} /></Labeled>
        <Labeled label="Phone"><input type="tel" maxLength={40} value={value('phone')} onChange={set('phone')} className={inputClass} /></Labeled>
        <div className="sm:col-span-2"><Labeled label="Location"><input maxLength={160} value={value('location')} onChange={set('location')} className={inputClass} /></Labeled></div>
      </div>
      <Labeled label="Summary"><AutoTextarea maxLength={2000} value={value('summary')} onChange={set('summary')} /></Labeled>
      <Labeled label="Links" hint="One per line."><AutoTextarea value={links} onChange={(event) => setLinks(event.target.value)} placeholder="https://github.com/you" /></Labeled>
      <Labeled label="Interests" hint="Separate with commas."><input value={interests} onChange={(event) => setInterests(event.target.value)} className={inputClass} /></Labeled>
    </EditorDialog>
  )
}

/* Overview ------------------------------------------------------------------------- */

type Open = { kind: 'basics' } | { kind: 'section'; key: ResumeSection } | null

export function ResumeOverview({ resume, onChange, unplaced = 0 }: { resume: Resume; onChange: (resume: Resume) => void; unplaced?: number }) {
  const [open, setOpen] = useState<Open>(null)
  const filled = sectionDefs.filter((def) => (resume[def.key] as unknown[]).length > 0)
  const empty = sectionDefs.filter((def) => (resume[def.key] as unknown[]).length === 0)
  const contact = [resume.basics.email, resume.basics.phone, resume.basics.links.length ? `${resume.basics.links.length} ${resume.basics.links.length === 1 ? 'link' : 'links'}` : null].filter(Boolean).join(' · ')
  const openDef = open?.kind === 'section' ? sectionDefs.find((def) => def.key === open.key)! : null

  const row = (key: string, title: string, detail: string, issues: number, onClick: () => void) => (
    <li key={key}>
      <button type="button" onClick={onClick} className="flex h-full min-h-(--ob-card) w-full items-center gap-3 rounded-xl border border-line-strong px-3 py-2 text-left transition-colors hover:bg-surface">
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-2 text-sm font-semibold">
            {title}
            {issues > 0 && <span className="inline-flex items-center gap-1 rounded-full bg-risky-soft px-1.5 py-0.5 text-[11px] font-medium text-risky"><AlertTriangle className="size-3" aria-hidden />{issues} to check</span>}
          </span>
          <span className="mt-0.5 block truncate text-xs text-ink-muted">{detail || 'Not added'}</span>
        </span>
        <ChevronRight className="size-4 shrink-0 text-ink-muted" aria-hidden />
      </button>
    </li>
  )

  return (
    <div>
      <ul className="grid gap-(--ob-sm) sm:grid-cols-2" aria-label="Resume sections">
        {row('basics', 'Contact and summary', contact, 0, () => setOpen({ kind: 'basics' }))}
        {filled.map((def) => {
          const entries = resume[def.key] as unknown as Entry[]
          const count = entries.length
          const detail = `${count} ${count === 1 ? def.noun : `${def.noun}s`}: ${entries.slice(0, 2).map(def.title_of).filter(Boolean).join('; ')}`
          return row(def.key, def.title, detail, dateIssues(entries), () => setOpen({ kind: 'section', key: def.key }))
        })}
      </ul>
      <div className="mt-(--ob-sm) flex flex-wrap items-center gap-x-4 gap-y-1">
        {empty.length > 0 && (
          <label className="flex items-center gap-1.5 text-sm font-medium text-ink-muted">
            <Plus className="size-3.5" aria-hidden />
            <select aria-label="Add a section" value="" onChange={(event) => event.target.value && setOpen({ kind: 'section', key: event.target.value as ResumeSection })}
              className="cursor-pointer bg-transparent underline-offset-4 outline-none hover:text-ink hover:underline">
              <option value="">Add a section</option>
              {empty.map((def) => <option key={def.key} value={def.key}>{def.title}</option>)}
            </select>
          </label>
        )}
        {unplaced > 0 && (
          <p className="flex items-center gap-1.5 text-xs text-ink-muted">
            <AlertTriangle className="size-3.5 text-risky" aria-hidden />
            {unplaced} {unplaced === 1 ? 'line is' : 'lines are'} under Other details. Move {unplaced === 1 ? 'it' : 'them'} if {unplaced === 1 ? 'it belongs' : 'they belong'} somewhere else.
          </p>
        )}
      </div>
      {open?.kind === 'basics' && <BasicsDialog resume={resume} onClose={() => setOpen(null)} onSave={(next) => { onChange(next); setOpen(null) }} />}
      {openDef && (
        <SectionDialog def={openDef} entries={resume[openDef.key] as unknown as Entry[]} onClose={() => setOpen(null)}
          onSave={(entries) => { onChange({ ...resume, [openDef.key]: entries }); setOpen(null) }} />
      )}
    </div>
  )
}
