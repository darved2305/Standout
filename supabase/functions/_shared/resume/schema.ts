/**
 * The resume shapes shared by the parser, the browser and the database checks.
 *
 * `RawResume` is what the model (or the rule-based fallback) returns: every
 * value is copied from the document as written. `Resume` is what we store:
 * the same values after they have been checked against the source text,
 * with dates read into a year and month, and an ID on every entry so the
 * interface can edit lists safely.
 *
 * Any change here must also change `resume_conforms()` in the database and
 * bump RESUME_SCHEMA_VERSION.
 */

export const RESUME_SCHEMA_VERSION = 1

export const LIMITS = {
  text: 600,
  longText: 2000,
  listItem: 600,
  education: 12,
  experience: 30,
  projects: 40,
  activities: 30,
  achievements: 40,
  certifications: 40,
  publications: 30,
  skillGroups: 20,
  skillsPerGroup: 80,
  highlights: 20,
  links: 20,
  languages: 20,
  interests: 40,
  other: 20,
  otherItems: 60,
  technologies: 40,
} as const

export const employmentTypes = ['internship', 'full_time', 'part_time', 'contract', 'freelance', 'apprenticeship', 'research', 'other'] as const
export type EmploymentType = (typeof employmentTypes)[number]

export const activityKinds = ['leadership', 'volunteering', 'club', 'event', 'other'] as const
export type ActivityKind = (typeof activityKinds)[number]

export const documentKinds = ['resume', 'not_resume', 'unclear'] as const
export type DocumentKind = (typeof documentKinds)[number]

export const linkKinds = ['linkedin', 'github', 'gitlab', 'portfolio', 'leetcode', 'codeforces', 'codechef', 'hackerrank', 'kaggle', 'behance', 'dribbble', 'medium', 'x', 'scholar', 'other'] as const
export type LinkKind = (typeof linkKinds)[number]

type Text = string | null

export type RawResume = {
  document_kind: DocumentKind
  basics: { name: Text; headline: Text; email: Text; phone: Text; location: Text; summary: Text; links: { label: Text; url: string }[] }
  education: { institution: Text; degree: Text; field: Text; start: Text; end: Text; grade: Text; location: Text; details: string[] }[]
  experience: { organization: Text; title: Text; employment_type: EmploymentType; start: Text; end: Text; location: Text; highlights: string[] }[]
  projects: { name: Text; role: Text; start: Text; end: Text; url: Text; technologies: string[]; highlights: string[] }[]
  activities: { organization: Text; role: Text; kind: ActivityKind; start: Text; end: Text; highlights: string[] }[]
  achievements: { title: Text; issuer: Text; date: Text; details: Text }[]
  certifications: { name: Text; issuer: Text; date: Text; url: Text }[]
  publications: { title: Text; venue: Text; date: Text; url: Text }[]
  skills: { category: Text; items: string[] }[]
  languages: { language: string; proficiency: Text }[]
  interests: string[]
  other: { heading: Text; items: string[] }[]
}

/** A date as written, plus what we could read from it. */
export type ResumeDate = {
  text: string
  year: number | null
  month: number | null
  present: boolean
  issue: DateIssue | null
}
export const dateIssues = ['unreadable', 'invalid_month', 'invalid_day', 'implausible_year', 'in_future', 'end_before_start'] as const
export type DateIssue = (typeof dateIssues)[number]

type Id = { id: string }
type Span = { start: ResumeDate | null; end: ResumeDate | null }

export type Resume = {
  schema_version: typeof RESUME_SCHEMA_VERSION
  basics: { name: Text; headline: Text; email: Text; phone: Text; location: Text; summary: Text; links: (Id & { label: Text; url: string; kind: LinkKind })[] }
  education: (Id & Span & { institution: Text; degree: Text; field: Text; grade: Text; location: Text; details: string[] })[]
  experience: (Id & Span & { organization: Text; title: Text; employment_type: EmploymentType; location: Text; highlights: string[] })[]
  projects: (Id & Span & { name: Text; role: Text; url: Text; technologies: string[]; highlights: string[] })[]
  activities: (Id & Span & { organization: Text; role: Text; kind: ActivityKind; highlights: string[] })[]
  achievements: (Id & { title: Text; issuer: Text; date: ResumeDate | null; details: Text })[]
  certifications: (Id & { name: Text; issuer: Text; date: ResumeDate | null; url: Text })[]
  publications: (Id & { title: Text; venue: Text; date: ResumeDate | null; url: Text })[]
  skills: (Id & { category: Text; items: string[] })[]
  languages: (Id & { language: string; proficiency: Text })[]
  interests: string[]
  other: (Id & { heading: Text; items: string[] })[]
}

export const resumeSections = ['education', 'experience', 'projects', 'activities', 'achievements', 'certifications', 'publications', 'skills', 'languages', 'other'] as const
export type ResumeSection = (typeof resumeSections)[number]

export function emptyResume(): Resume {
  return {
    schema_version: RESUME_SCHEMA_VERSION,
    basics: { name: null, headline: null, email: null, phone: null, location: null, summary: null, links: [] },
    education: [], experience: [], projects: [], activities: [], achievements: [],
    certifications: [], publications: [], skills: [], languages: [], interests: [], other: [],
  }
}

/* JSON Schema for the model's structured output ------------------------- */

const text = { type: ['string', 'null'] }
const list = { type: 'array', items: { type: 'string' } }
const object = (properties: Record<string, unknown>) => ({
  type: 'object',
  properties,
  required: Object.keys(properties),
  additionalProperties: false,
})
const array = (item: Record<string, unknown>) => ({ type: 'array', items: object(item) })

/** Strict mode needs every property listed in `required` and no extra keys. */
export const rawResumeJsonSchema = object({
  document_kind: { type: 'string', enum: [...documentKinds] },
  basics: object({
    name: text, headline: text, email: text, phone: text, location: text, summary: text,
    links: array({ label: text, url: { type: 'string' } }),
  }),
  education: array({ institution: text, degree: text, field: text, start: text, end: text, grade: text, location: text, details: list }),
  experience: array({ organization: text, title: text, employment_type: { type: 'string', enum: [...employmentTypes] }, start: text, end: text, location: text, highlights: list }),
  projects: array({ name: text, role: text, start: text, end: text, url: text, technologies: list, highlights: list }),
  activities: array({ organization: text, role: text, kind: { type: 'string', enum: [...activityKinds] }, start: text, end: text, highlights: list }),
  achievements: array({ title: text, issuer: text, date: text, details: text }),
  certifications: array({ name: text, issuer: text, date: text, url: text }),
  publications: array({ title: text, venue: text, date: text, url: text }),
  skills: array({ category: text, items: list }),
  languages: array({ language: { type: 'string' }, proficiency: text }),
  interests: list,
  other: array({ heading: text, items: list }),
})
