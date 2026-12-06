import { parseResumeDate, parseSpan } from './dates.ts'
import { findEmails, findPhones, findUrls, isEmail, linkKind, normalizePhone, normalizeUrl, urlKey } from './contacts.ts'
import { isHeading, SourceIndex, unplacedLines } from './ground.ts'
import {
  activityKinds, documentKinds, emptyResume, employmentTypes, LIMITS,
  type ActivityKind, type DocumentKind, type EmploymentType, type RawResume, type Resume, type ResumeDate,
} from './schema.ts'
import { cleanField, squash, uniqueBy } from './text.ts'

export type ParseWarning = { code: 'ungrounded' | 'invalid_url' | 'invalid_email' | 'date_issue' | 'truncated' | 'duplicate'; path: string; value?: string }

export type ParseReport = {
  document_kind: DocumentKind
  warnings: ParseWarning[]
  unplaced: string[]
  stats: { fields: number; entries: number; removed: number; date_issues: number; source_lines: number; placed_lines: number }
}

type Source = { text: string; links?: string[] }

/**
 * Turns the model's raw output into a stored resume:
 *  - every value must appear in the source text, or it is removed and reported;
 *  - dates are read and checked; bad dates are kept and flagged;
 *  - emails, phone numbers and links found in the text fill any gaps the model left;
 *  - every source line that ended up nowhere is returned as `unplaced`.
 */
export function finalizeResume(raw: unknown, source: Source, now = new Date()): { resume: Resume; report: ParseReport } {
  const input = (raw && typeof raw === 'object' ? raw : {}) as Partial<RawResume>
  const index = new SourceIndex(source.text, source.links ?? [])
  const warnings: ParseWarning[] = []
  const resume = emptyResume()
  const placed: string[] = []
  let fields = 0
  let removed = 0
  let dateIssues = 0

  const id = () => crypto.randomUUID()
  const list = <T>(value: unknown): T[] => (Array.isArray(value) ? value as T[] : [])

  function field(value: unknown, path: string, max: number = LIMITS.text): string | null {
    const text = cleanField(value, max)
    if (!text) return null
    if (!index.match(text)) {
      warnings.push({ code: 'ungrounded', path, value: text.slice(0, 120) })
      removed++
      return null
    }
    if (typeof value === 'string' && [...value.trim()].length > max) warnings.push({ code: 'truncated', path })
    fields++
    placed.push(text)
    return text
  }

  function strings(value: unknown, path: string, maxItems: number, maxLength: number = LIMITS.listItem): string[] {
    const items = list<unknown>(value)
    if (items.length > maxItems) warnings.push({ code: 'truncated', path })
    const out: string[] = []
    items.slice(0, maxItems).forEach((item, i) => {
      const text = field(item, `${path}[${i}]`, maxLength)
      if (text && !out.some((existing) => squash(existing) === squash(text))) out.push(text)
    })
    return out
  }

  function date(value: unknown, path: string): ResumeDate | null {
    const parsed = parseResumeDate(value, now)
    return parsed && checkDate(parsed, path)
  }

  function checkDate(parsed: ResumeDate, path: string): ResumeDate | null {
    if (!parsed.present && !index.match(parsed.text)) {
      warnings.push({ code: 'ungrounded', path, value: parsed.text })
      removed++
      return null
    }
    fields++
    placed.push(parsed.text)
    if (parsed.issue) {
      dateIssues++
      warnings.push({ code: 'date_issue', path, value: `${parsed.text}: ${parsed.issue}` })
    }
    return parsed
  }

  function span(start: unknown, end: unknown, path: string) {
    const parsed = parseSpan(start, end, now)
    return {
      start: parsed.start && checkDate(parsed.start, `${path}.start`),
      end: parsed.end && checkDate(parsed.end, `${path}.end`),
    }
  }

  function url(value: unknown, path: string): string | null {
    const text = cleanField(value, LIMITS.text)
    if (!text) return null
    // Phone and email links are contact details, already read from the text.
    if (/^(tel|mailto):/i.test(text)) return null
    const normalized = normalizeUrl(text)
    if (!normalized) {
      warnings.push({ code: 'invalid_url', path, value: text })
      return null
    }
    if (!index.hasUrl(normalized) && !index.match(text)) {
      warnings.push({ code: 'ungrounded', path, value: text })
      removed++
      return null
    }
    fields++
    placed.push(text, normalized)
    return normalized
  }

  function pick<T extends string>(value: unknown, allowed: readonly T[], fallback: T): T {
    return allowed.includes(value as T) ? value as T : fallback
  }

  const hasContent = (entry: object) => Object.entries(entry).some(([key, value]) =>
    key !== 'id' && key !== 'kind' && key !== 'employment_type' && (Array.isArray(value) ? value.length > 0 : value !== null))

  /* Basics -------------------------------------------------------------- */
  const basics = (input.basics ?? {}) as Partial<RawResume['basics']>
  resume.basics.name = field(basics.name, 'basics.name', 120)
  resume.basics.headline = field(basics.headline, 'basics.headline')
  resume.basics.location = field(basics.location, 'basics.location', 160)
  resume.basics.summary = field(basics.summary, 'basics.summary', LIMITS.longText)

  const emailText = cleanField(basics.email, 254)?.toLowerCase().replace(/^mailto:/, '') ?? null
  const emailsInText = findEmails(source.text)
  if (emailText && isEmail(emailText) && emailsInText.includes(emailText)) {
    resume.basics.email = emailText
  } else {
    if (emailText) warnings.push({ code: isEmail(emailText) ? 'ungrounded' : 'invalid_email', path: 'basics.email', value: emailText })
    resume.basics.email = emailsInText[0] ?? null
  }
  if (resume.basics.email) { fields++; placed.push(resume.basics.email) }

  const phoneText = cleanField(basics.phone, 40)
  const phonesInText = findPhones(source.text)
  const phoneSource = phoneText && phonesInText.some((phone) => phone.replace(/\D/g, '').endsWith(phoneText.replace(/\D/g, '').slice(-10)))
    ? phoneText : phonesInText[0] ?? null
  if (phoneText && phoneSource !== phoneText) warnings.push({ code: 'ungrounded', path: 'basics.phone', value: phoneText })
  resume.basics.phone = phoneSource ? normalizePhone(phoneSource) : null
  if (resume.basics.phone) { fields++; placed.push(phoneSource!) }

  const linkCandidates: { label: unknown; url: unknown; path: string }[] = list<{ label?: unknown; url?: unknown }>(basics.links)
    .map((link, i) => ({ label: link?.label, url: link?.url, path: `basics.links[${i}]` }))
  // Links hidden behind words like "LinkedIn" only exist in the file's link annotations.
  for (const link of [...(source.links ?? []), ...findUrls(source.text)]) linkCandidates.push({ label: null, url: link, path: 'basics.links' })
  const projectUrls = new Set<string>()
  for (const project of list<{ url?: unknown }>(input.projects)) {
    const normalized = typeof project?.url === 'string' ? normalizeUrl(project.url) : null
    if (normalized) projectUrls.add(urlKey(normalized))
  }
  for (const candidate of linkCandidates) {
    if (resume.basics.links.length >= LIMITS.links) break
    const normalized = url(candidate.url, candidate.path)
    if (!normalized || projectUrls.has(urlKey(normalized))) continue
    if (resume.basics.links.some((link) => urlKey(link.url) === urlKey(normalized))) continue
    const label = cleanField(candidate.label, 60)
    resume.basics.links.push({ id: id(), label: label && index.match(label) ? label : null, url: normalized, kind: linkKind(normalized) })
  }

  /* Sections ------------------------------------------------------------ */
  list<RawResume['education'][number]>(input.education).slice(0, LIMITS.education).forEach((entry, i) => {
    const path = `education[${i}]`
    const item = {
      id: id(), institution: field(entry?.institution, `${path}.institution`), degree: field(entry?.degree, `${path}.degree`),
      field: field(entry?.field, `${path}.field`), grade: field(entry?.grade, `${path}.grade`, 80),
      location: field(entry?.location, `${path}.location`, 160), details: strings(entry?.details, `${path}.details`, LIMITS.highlights),
      ...span(entry?.start, entry?.end, path),
    }
    if (hasContent(item)) resume.education.push(item)
  })

  list<RawResume['experience'][number]>(input.experience).slice(0, LIMITS.experience).forEach((entry, i) => {
    const path = `experience[${i}]`
    const item = {
      id: id(), organization: field(entry?.organization, `${path}.organization`), title: field(entry?.title, `${path}.title`),
      employment_type: pick<EmploymentType>(entry?.employment_type, employmentTypes, 'other'),
      location: field(entry?.location, `${path}.location`, 160), highlights: strings(entry?.highlights, `${path}.highlights`, LIMITS.highlights),
      ...span(entry?.start, entry?.end, path),
    }
    if (hasContent(item)) resume.experience.push(item)
  })

  const fileLinks = [...(source.links ?? []), ...findUrls(source.text)].map((link) => normalizeUrl(link)).filter((link): link is string => Boolean(link))
  function projectUrl(entry: RawResume['projects'][number] | undefined, path: string): string | null {
    const given = typeof entry?.url === 'string' && normalizeUrl(entry.url) ? url(entry.url, `${path}.url`) : null
    if (given) return given
    const name = squash(typeof entry?.name === 'string' ? entry.name.split(/[|:(-]/)[0] : '')
    if (name.length < 3) return typeof entry?.url === 'string' ? url(entry.url, `${path}.url`) : null
    const match = fileLinks.find((link) => squash(link.replace(/^https:\/\/[^/]+/, '')).includes(name))
    if (match) { fields++; placed.push(match, typeof entry?.url === 'string' ? entry.url : ''); return match }
    return typeof entry?.url === 'string' ? url(entry.url, `${path}.url`) : null
  }

  list<RawResume['projects'][number]>(input.projects).slice(0, LIMITS.projects).forEach((entry, i) => {
    const path = `projects[${i}]`
    const item = {
      id: id(), name: field(entry?.name, `${path}.name`), role: field(entry?.role, `${path}.role`), url: projectUrl(entry, path),
      technologies: strings(entry?.technologies, `${path}.technologies`, LIMITS.technologies, 80),
      highlights: strings(entry?.highlights, `${path}.highlights`, LIMITS.highlights), ...span(entry?.start, entry?.end, path),
    }
    if (hasContent(item)) resume.projects.push(item)
  })

  list<RawResume['activities'][number]>(input.activities).slice(0, LIMITS.activities).forEach((entry, i) => {
    const path = `activities[${i}]`
    const item = {
      id: id(), organization: field(entry?.organization, `${path}.organization`), role: field(entry?.role, `${path}.role`),
      kind: pick<ActivityKind>(entry?.kind, activityKinds, 'other'), highlights: strings(entry?.highlights, `${path}.highlights`, LIMITS.highlights),
      ...span(entry?.start, entry?.end, path),
    }
    if (hasContent(item)) resume.activities.push(item)
  })

  list<RawResume['achievements'][number]>(input.achievements).slice(0, LIMITS.achievements).forEach((entry, i) => {
    const path = `achievements[${i}]`
    const item = { id: id(), title: field(entry?.title, `${path}.title`), issuer: field(entry?.issuer, `${path}.issuer`),
      date: date(entry?.date, `${path}.date`), details: field(entry?.details, `${path}.details`, LIMITS.longText) }
    if (hasContent(item)) resume.achievements.push(item)
  })

  list<RawResume['certifications'][number]>(input.certifications).slice(0, LIMITS.certifications).forEach((entry, i) => {
    const path = `certifications[${i}]`
    const item = { id: id(), name: field(entry?.name, `${path}.name`), issuer: field(entry?.issuer, `${path}.issuer`),
      date: date(entry?.date, `${path}.date`), url: url(entry?.url, `${path}.url`) }
    if (hasContent(item)) resume.certifications.push(item)
  })

  list<RawResume['publications'][number]>(input.publications).slice(0, LIMITS.publications).forEach((entry, i) => {
    const path = `publications[${i}]`
    const item = { id: id(), title: field(entry?.title, `${path}.title`), venue: field(entry?.venue, `${path}.venue`),
      date: date(entry?.date, `${path}.date`), url: url(entry?.url, `${path}.url`) }
    if (hasContent(item)) resume.publications.push(item)
  })

  list<RawResume['skills'][number]>(input.skills).slice(0, LIMITS.skillGroups).forEach((entry, i) => {
    const path = `skills[${i}]`
    const items = strings(entry?.items, `${path}.items`, LIMITS.skillsPerGroup, 80)
    if (!items.length) return
    // A group label like "Languages" is often the model's wording. Keep it only when the document uses it.
    const label = cleanField(entry?.category, 80)
    resume.skills.push({ id: id(), category: label && index.match(label) ? label : null, items })
  })

  list<RawResume['languages'][number]>(input.languages).slice(0, LIMITS.languages).forEach((entry, i) => {
    const language = field(entry?.language, `languages[${i}].language`, 60)
    if (language) resume.languages.push({ id: id(), language, proficiency: field(entry?.proficiency, `languages[${i}].proficiency`, 80) })
  })

  resume.interests = strings(input.interests, 'interests', LIMITS.interests, 120)

  list<RawResume['other'][number]>(input.other).slice(0, LIMITS.other).forEach((entry, i) => {
    const items = strings(entry?.items, `other[${i}].items`, LIMITS.otherItems)
    if (items.length) resume.other.push({ id: id(), heading: field(entry?.heading, `other[${i}].heading`, 120), items })
  })

  /* Duplicates and coverage --------------------------------------------- */
  const before = resume.experience.length + resume.projects.length + resume.education.length
  resume.experience = uniqueBy(resume.experience, (e) => squash(`${e.organization}|${e.title}|${e.start?.text}`))
  resume.projects = uniqueBy(resume.projects, (p) => squash(`${p.name}|${p.highlights[0] ?? ''}`))
  resume.education = uniqueBy(resume.education, (e) => squash(`${e.institution}|${e.degree}|${e.end?.text}`))
  if (resume.experience.length + resume.projects.length + resume.education.length < before) warnings.push({ code: 'duplicate', path: 'sections' })

  const unplaced = unplacedLines(index, placed).slice(0, 80)
  const entries = resume.education.length + resume.experience.length + resume.projects.length + resume.activities.length +
    resume.achievements.length + resume.certifications.length + resume.publications.length + resume.skills.length +
    resume.languages.length + resume.other.length

  return {
    resume,
    report: {
      document_kind: pick<DocumentKind>(input.document_kind, documentKinds, 'unclear'),
      warnings: warnings.slice(0, 200),
      unplaced,
      stats: { fields, entries, removed, date_issues: dateIssues, source_lines: index.lines.length, placed_lines: index.lines.length - unplaced.length },
    },
  }
}

/** The nearest heading above each line in the source, so recovered lines keep their context. */
export function headingsFor(text: string, lines: string[]): Map<string, string | null> {
  const index = new SourceIndex(text)
  const out = new Map<string, string | null>()
  let heading: string | null = null
  for (const line of index.lines) {
    if (isHeading(line) || /^[A-Z][A-Z &/-]{4,39}$/.test(line)) heading = line
    if (lines.includes(line) && !out.has(line)) out.set(line, heading)
  }
  return out
}

/**
 * Lines that are still unplaced after recovery are filed under "Other", grouped
 * by the heading they appeared under, so nothing from the document is lost.
 */
export function fileUnplaced(resume: Resume, report: ParseReport, text: string): void {
  if (!report.unplaced.length) return
  const headings = headingsFor(text, report.unplaced)
  const groups = new Map<string, string[]>()
  for (const line of report.unplaced) {
    const heading = headings.get(line) ?? ''
    groups.set(heading, [...(groups.get(heading) ?? []), [...line].slice(0, LIMITS.listItem).join('')])
  }
  for (const [heading, items] of groups) {
    const existing = resume.other.find((entry) => (entry.heading ?? '') === heading)
    if (existing) existing.items.push(...items.filter((item) => !existing.items.includes(item)).slice(0, LIMITS.otherItems - existing.items.length))
    else if (resume.other.length < LIMITS.other) resume.other.push({ id: crypto.randomUUID(), heading: heading || null, items: items.slice(0, LIMITS.otherItems) })
  }
}

/** Concatenate the sections of two raw results (the first pass and the recovery pass). */
export function mergeRaw(base: unknown, extra: unknown): unknown {
  if (!base || typeof base !== 'object' || !extra || typeof extra !== 'object') return base
  const a = base as Record<string, unknown>
  const b = extra as Record<string, unknown>
  const merged: Record<string, unknown> = { ...a }
  for (const key of ['education', 'experience', 'projects', 'activities', 'achievements', 'certifications', 'publications', 'skills', 'languages', 'interests', 'other']) {
    merged[key] = [...(Array.isArray(a[key]) ? a[key] as unknown[] : []), ...(Array.isArray(b[key]) ? b[key] as unknown[] : [])]
  }
  const basicsA = (a.basics ?? {}) as Record<string, unknown>
  const basicsB = (b.basics ?? {}) as Record<string, unknown>
  merged.basics = {
    ...basicsA,
    ...Object.fromEntries(Object.entries(basicsB).filter(([key, value]) => key !== 'links' && value && !basicsA[key])),
    links: [...(Array.isArray(basicsA.links) ? basicsA.links : []), ...(Array.isArray(basicsB.links) ? basicsB.links : [])],
  }
  return merged
}
