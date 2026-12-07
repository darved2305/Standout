import type { LinkKind, Resume, ResumeDate } from '../resume/schema.ts'

/**
 * What a founder (or a hiring tool) may see of a student. The page, the function,
 * the student's own preview and the JSON-LD all come from buildPublicProfile(), so
 * what the student previews is exactly what is served. Email, phone, location and
 * the resume file are never read here.
 */

export const publicSections = ['education', 'experience', 'projects', 'skills', 'links'] as const
export type PublicSection = (typeof publicSections)[number]
export const sectionTitles: Record<PublicSection, string> = { education: 'Education', experience: 'Experience', projects: 'Projects', skills: 'Skills', links: 'Links' }

/** resume: matches what the resume parser read from the file. edited: changed by the student afterwards. unchecked: no uploaded resume to compare with. */
export type Basis = 'resume' | 'edited' | 'unchecked'
export type Block<T> = { basis: Basis; date_issues: number; notes: string[]; items: T[] }
type Dates = { start: ResumeDate | null; end: ResumeDate | null }

export type PublicProfile = {
  handle: string
  name: string
  direction: string | null
  updated_at: string
  sections: {
    education?: Block<Dates & { institution: string | null; degree: string | null; field: string | null; grade: string | null; details: string[] }>
    experience?: Block<Dates & { organization: string | null; title: string | null; employment_type: string; highlights: string[] }>
    projects?: Block<Dates & { name: string | null; role: string | null; url: string | null; technologies: string[]; highlights: string[] }>
    skills?: Block<{ category: string | null; items: string[] }>
    links?: Block<{ kind: LinkKind; label: string | null; url: string }>
  }
}

export type PublicInput = {
  handle: string
  name: string
  direction: string
  headline: string | null
  updated_at: string
  sections: readonly string[]
  resume: Resume | null
  original: Resume | null
}

const canon = (value: unknown) => JSON.stringify(value, (key, item) => {
  if (key === 'id') return undefined
  if (item && typeof item === 'object' && !Array.isArray(item)) return Object.fromEntries(Object.entries(item).sort(([a], [b]) => (a < b ? -1 : 1)))
  return item
})

const webUrl = (value: string | null) => (value && /^https?:\/\/[^\s]+$/i.test(value) ? value : null)
const issues = (entries: Dates[]) => entries.reduce((sum, entry) => sum + (entry.start?.issue ? 1 : 0) + (entry.end?.issue ? 1 : 0), 0)

function block<T extends Dates | object>(items: T[], current: unknown, original: unknown, hasOriginal: boolean): Block<T> {
  const basis: Basis = !hasOriginal ? 'unchecked' : canon(current) === canon(original) ? 'resume' : 'edited'
  const dateIssues = issues(items as Dates[])
  const notes: string[] = []
  if (basis === 'edited') notes.push('Edited after the resume was uploaded, so not checked against the file.')
  if (basis === 'unchecked') notes.push('Not checked against an uploaded resume.')
  if (dateIssues) notes.push(`${dateIssues === 1 ? 'One date looks' : `${dateIssues} dates look`} wrong and is shown as written.`)
  return { basis, date_issues: dateIssues, notes, items }
}

export function buildPublicProfile(input: PublicInput): PublicProfile {
  const { resume, original } = input
  const wanted = publicSections.filter((section) => input.sections.includes(section))
  const sections: PublicProfile['sections'] = {}
  if (resume) {
    const has = original !== null
    for (const section of wanted) {
      if (section === 'education' && resume.education.length) {
        sections.education = block(resume.education.map((e) => ({ institution: e.institution, degree: e.degree, field: e.field, grade: e.grade, details: e.details, start: e.start, end: e.end })), resume.education, original?.education, has)
      } else if (section === 'experience' && resume.experience.length) {
        sections.experience = block(resume.experience.map((e) => ({ organization: e.organization, title: e.title, employment_type: e.employment_type, highlights: e.highlights, start: e.start, end: e.end })), resume.experience, original?.experience, has)
      } else if (section === 'projects' && resume.projects.length) {
        sections.projects = block(resume.projects.map((p) => ({ name: p.name, role: p.role, url: webUrl(p.url), technologies: p.technologies, highlights: p.highlights, start: p.start, end: p.end })), resume.projects, original?.projects, has)
      } else if (section === 'skills' && resume.skills.length) {
        sections.skills = block(resume.skills.map((s) => ({ category: s.category, items: s.items })), resume.skills, original?.skills, has)
      } else if (section === 'links') {
        const links = resume.basics.links.filter((l) => webUrl(l.url)).map((l) => ({ kind: l.kind, label: l.label, url: l.url }))
        if (links.length) sections.links = block(links, resume.basics.links, original?.basics.links, has)
      }
    }
  }
  return { handle: input.handle, name: input.name, direction: input.direction || input.headline || null, updated_at: input.updated_at, sections }
}

const isoDate = (date: ResumeDate | null) => (date && !date.issue && date.year ? `${date.year}${date.month ? `-${String(date.month).padStart(2, '0')}` : ''}` : undefined)
const some = <T>(items: T[]) => (items.length ? items : undefined)

/** schema.org markup for the same data, for search and hiring tools. */
export function buildJsonLd(profile: PublicProfile, pageUrl: string | null) {
  const { education, experience, projects, skills, links } = profile.sections
  const personId = `${pageUrl ?? ''}#person`
  const knows = [...new Set((skills?.items ?? []).flatMap((group) => group.items))].slice(0, 60)
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Person',
        '@id': personId,
        name: profile.name,
        url: pageUrl ?? undefined,
        description: profile.direction ?? undefined,
        sameAs: some((links?.items ?? []).map((link) => link.url)),
        knowsAbout: some(knows),
        alumniOf: some((education?.items ?? []).filter((e) => e.institution).map((e) => ({ '@type': 'EducationalOrganization', name: e.institution }))),
        hasCredential: some((education?.items ?? []).filter((e) => e.degree).map((e) => ({
          '@type': 'EducationalOccupationalCredential',
          name: [e.degree, e.field].filter(Boolean).join(', '),
          credentialCategory: 'degree',
          recognizedBy: e.institution ? { '@type': 'EducationalOrganization', name: e.institution } : undefined,
        }))),
        memberOf: some((experience?.items ?? []).filter((e) => e.organization).map((e) => ({
          '@type': 'OrganizationRole',
          roleName: e.title ?? undefined,
          startDate: isoDate(e.start),
          endDate: isoDate(e.end),
          memberOf: { '@type': 'Organization', name: e.organization },
        }))),
      },
      ...(projects?.items ?? []).filter((p) => p.name).map((p) => ({
        '@type': 'CreativeWork',
        name: p.name,
        url: p.url ?? undefined,
        description: p.highlights.join(' ') || undefined,
        keywords: p.technologies.join(', ') || undefined,
        creator: { '@id': personId },
        dateCreated: isoDate(p.start),
      })),
    ],
  }
}
