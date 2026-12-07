import { emptyResume } from '../resume/schema.ts'
import { buildEvidence, type CallInput } from './evidence.ts'

/** A student, a founder and a company for tests. Nothing here is a real person. */
export function sampleInput(overrides: Partial<CallInput> = {}): CallInput {
  const resume = emptyResume()
  resume.experience.push({ id: 'e1', start: null, end: null, organization: 'Zoho', title: 'Backend intern', employment_type: 'internship', location: null, highlights: ['Cut report generation time from 40s to 9s by caching Postgres queries', 'Wrote integration tests for the billing service'] })
  resume.projects.push({ id: 'p1', start: null, end: null, name: 'Mandi Price Watch', role: null, url: null, technologies: ['Python', 'FastAPI'], highlights: ['Scrapes daily crop prices for 1,200 farmers and sends SMS alerts'] })
  resume.projects.push({ id: 'p2', start: null, end: null, name: 'Chess Clock', role: null, url: null, technologies: ['React'], highlights: [] })
  resume.skills.push({ id: 's1', category: 'Languages', items: ['Python', 'TypeScript', 'SQL'] })
  resume.education.push({ id: 'd1', start: null, end: null, institution: 'NIT Trichy', degree: 'B.Tech', field: 'Computer Science', grade: null, location: null, details: [] })
  return {
    display_name: 'Riya Sharma', resume,
    founder: { full_name: 'Asha Menon', title: 'Co-founder and CEO', bio: 'Asha built payments infrastructure at a large bank before starting Ledgerly. She writes short, direct emails.' },
    startup: { name: 'Ledgerly', one_liner: 'Accounting automation for small shops in India', description: 'Ledgerly reads GST invoices and keeps the books up to date for small retailers.', industry: 'Fintech', city: 'Bengaluru' },
    jobs: [{ title: 'Backend Engineer Intern', skills: ['Python', 'PostgreSQL'], role: null, min_experience: null, location: 'Bengaluru' }],
    reply: 'Thanks for writing, Riya. Happy to talk. Are you free for a quick call on Thursday afternoon?',
    ...overrides,
  }
}

export const sampleEvidence = (overrides: Partial<CallInput> = {}) => buildEvidence(sampleInput(overrides))
