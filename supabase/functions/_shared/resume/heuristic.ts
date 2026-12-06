import { findEmails, findPhones, findUrls } from './contacts.ts'
import type { RawResume } from './schema.ts'
import { sourceLines, tokens } from './text.ts'

type Section = 'summary' | 'education' | 'experience' | 'projects' | 'activities' | 'achievements' | 'certifications' | 'publications' | 'skills' | 'languages' | 'interests' | 'other'

const headings: [RegExp, Section][] = [
  [/^(professional\s+)?(summary|profile|objective|about( me)?|career objective)$/, 'summary'],
  [/^(education|academic(s| background| qualifications| details)?|qualifications|scholastic( record)?)$/, 'education'],
  [/^((work|professional|relevant)\s+)?(experience|employment( history)?|internships?|work history)$/, 'experience'],
  [/^((academic|personal|key|selected|major)\s+)?projects?$/, 'projects'],
  [/^(positions? of responsibility|leadership( experience)?|extra[- ]?curricular( activities)?|co[- ]?curricular( activities)?|activities|volunteer(ing| experience)?|clubs?)$/, 'activities'],
  [/^(achievements?|awards?( and achievements)?|honou?rs( and awards)?|accomplishments)$/, 'achievements'],
  [/^(certifications?|certificates?|licenses?( and certifications)?|courses?( and certifications)?|trainings?)$/, 'certifications'],
  [/^(publications?|research( papers)?|papers)$/, 'publications'],
  [/^((technical|key|core|relevant)\s+)?(skills?|technologies|tools|competencies|tech stack)( and tools)?$/, 'skills'],
  [/^languages?( known)?$/, 'languages'],
  [/^(interests|hobbies( and interests)?)$/, 'interests'],
]

function sectionOf(line: string): Section | 'heading' | null {
  const text = line.toLowerCase().replace(/[^a-z\s&-]/g, '').replace(/&/g, 'and').replace(/\s+/g, ' ').trim()
  if (!text || text.split(' ').length > 5) return null
  for (const [pattern, section] of headings) if (pattern.test(text)) return section
  return null
}

const dateRange = /((jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?\s*'?\d{2,4}|\d{1,2}[/-]\d{2,4}|\b(19|20)\d{2}\b)\s*(-|\u2013|\u2014|to)\s*((jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?\s*'?\d{2,4}|\d{1,2}[/-]\d{2,4}|\b(19|20)\d{2}\b|present|current|now|ongoing)/i

function rangeIn(line: string): [string, string] | null {
  const match = line.match(dateRange)
  return match ? [match[1], match[5]] : null
}

const bullet = /^[\u2022\u25aa\u25cf\u25e6\u2023\u2219\u00b7*\->]\s*/

/**
 * A rule-based reader used when no model is available. It finds the usual
 * headings, keeps every line under the section it belongs to and fills the
 * contact details. Entries are split on date ranges. It's less precise than
 * the model, so the student reviews the result either way.
 */
export function heuristicResume(text: string): RawResume {
  const lines = sourceLines(text)
  const blocks = new Map<Section, string[]>()
  let current: Section | null = null
  const header: string[] = []
  for (const line of lines) {
    const section = sectionOf(line)
    if (section && section !== 'heading') { current = section; if (!blocks.has(section)) blocks.set(section, []); continue }
    if (current) blocks.get(current)!.push(line)
    else header.push(line)
  }

  const contactLine = (line: string) => findEmails(line).length > 0 || findPhones(line).length > 0 || findUrls(line).length > 0
  const name = header.find((line) => !contactLine(line) && /^[\p{L} .'-]{3,60}$/u.test(line) && tokens(line).length <= 5) ?? null
  const headline = header.find((line) => line !== name && !contactLine(line) && line.length <= 120) ?? null

  const entries = (section: Section) => {
    const out: { heading: string; range: [string, string] | null; lines: string[] }[] = []
    for (const line of blocks.get(section) ?? []) {
      const range = rangeIn(line)
      const isBullet = bullet.test(line)
      if (!isBullet && (range || out.length === 0)) out.push({ heading: line.replace(dateRange, '').replace(/[|,\u2013\u2014-]\s*$/, '').trim(), range, lines: [] })
      else if (!isBullet && out.length && !out[out.length - 1].range && rangeIn(line)) out[out.length - 1].range = rangeIn(line)
      else out[out.length - 1]?.lines.push(line.replace(bullet, ''))
    }
    return out
  }

  const raw: RawResume = {
    document_kind: blocks.size >= 2 ? 'resume' : 'unclear',
    basics: {
      name, headline, email: findEmails(text)[0] ?? null, phone: findPhones(text)[0] ?? null, location: null,
      summary: (blocks.get('summary') ?? []).join(' ') || null,
      links: findUrls(text).map((url) => ({ label: null, url })),
    },
    education: entries('education').map((e) => ({ institution: e.heading || null, degree: e.lines[0] ?? null, field: null, start: e.range?.[0] ?? null, end: e.range?.[1] ?? null, grade: null, location: null, details: e.lines.slice(1) })),
    experience: entries('experience').map((e) => ({ organization: e.heading || null, title: null, employment_type: /intern/i.test(e.heading) ? 'internship' : 'other', start: e.range?.[0] ?? null, end: e.range?.[1] ?? null, location: null, highlights: e.lines })),
    projects: entries('projects').map((e) => ({ name: e.heading || null, role: null, start: e.range?.[0] ?? null, end: e.range?.[1] ?? null, url: null, technologies: [], highlights: e.lines })),
    activities: entries('activities').map((e) => ({ organization: e.heading || null, role: null, kind: 'other', start: e.range?.[0] ?? null, end: e.range?.[1] ?? null, highlights: e.lines })),
    achievements: (blocks.get('achievements') ?? []).map((line) => ({ title: line.replace(bullet, ''), issuer: null, date: null, details: null })),
    certifications: (blocks.get('certifications') ?? []).map((line) => ({ name: line.replace(bullet, ''), issuer: null, date: null, url: null })),
    publications: (blocks.get('publications') ?? []).map((line) => ({ title: line.replace(bullet, ''), venue: null, date: null, url: null })),
    skills: (blocks.get('skills') ?? []).map((line) => {
      const [label, rest] = line.includes(':') ? [line.slice(0, line.indexOf(':')), line.slice(line.indexOf(':') + 1)] : [null, line]
      return { category: label, items: rest.replace(bullet, '').split(/[,;|\u2022]/).map((item) => item.trim()).filter(Boolean) }
    }),
    languages: (blocks.get('languages') ?? []).flatMap((line) => line.split(/[,;|\u2022]/)).map((item) => item.trim()).filter(Boolean).map((language) => ({ language, proficiency: null })),
    interests: (blocks.get('interests') ?? []).flatMap((line) => line.replace(bullet, '').split(/[,;|\u2022]/)).map((item) => item.trim()).filter(Boolean),
    other: (blocks.get('other') ?? []).length ? [{ heading: null, items: blocks.get('other')! }] : [],
  }
  return raw
}
