import { z } from 'zod'
import type { Resume } from '@shared/resume/schema.ts'

export const opportunities = {
  internship: 'Internships',
  first_role: 'First full-time role',
  part_time: 'Part-time work',
  research: 'Research or training',
  exploring: 'Still exploring',
} as const

export const interests = {
  engineering: 'Engineering',
  design: 'Design',
  product: 'Product',
  data: 'Data & AI',
  growth: 'Marketing & growth',
  business: 'Business',
  research: 'Research',
  operations: 'Operations',
} as const

export const educationStages = {
  school: 'School or foundation year',
  undergraduate: 'Undergraduate',
  postgraduate: 'Postgraduate',
  vocational: 'Vocational training or bootcamp',
  independent: 'Independent study',
  recent_graduate: 'Recently graduated',
  other: 'Another path',
} as const

export const wizardSteps = ['resume', 'profile', 'goals'] as const

const goals = z.object({
  opportunities: z.array(z.enum(Object.keys(opportunities) as (keyof typeof opportunities)[])).min(1).max(3),
  interests: z.array(z.enum(Object.keys(interests) as (keyof typeof interests)[])).max(8),
  direction: z.string().trim().max(120),
})
// The database checks the resume's full shape (resume_conforms). Here we only confirm it is an object.
const resumeValue = z.custom<Resume | null>((value) => value === null || (typeof value === 'object' && !Array.isArray(value)))
const background = z.object({
  display_name: z.string().trim().min(1).max(80),
  education_stage: z.enum(Object.keys(educationStages) as (keyof typeof educationStages)[]).nullable(),
  background: z.string().trim().max(1000),
  resume: resumeValue,
})
const resumeChoice = z.object({ resume_document_id: z.string().uuid().nullable() })

export const profileSchema = goals.extend(background.shape).extend(resumeChoice.shape).extend({
  // Goals are the last step, so a saved profile may not have any yet.
  opportunities: z.array(z.enum(Object.keys(opportunities) as (keyof typeof opportunities)[])).max(3),
  display_name: z.string().max(80),
  next_step: z.union([z.literal(1), z.literal(2), z.literal(3)]),
  completed_at: z.string().nullable(),
  revision: z.int().nonnegative(),
})
export type Profile = z.infer<typeof profileSchema>
export type ProfileDraft = z.input<typeof goals> & z.input<typeof background> & z.input<typeof resumeChoice>

export function makeDraft(profile: Profile | null, name: unknown): ProfileDraft {
  const nameFromAccount = typeof name === 'string' ? [...name.trim()].slice(0, 80).join('') : ''
  if (profile) return { ...profile, display_name: profile.display_name || nameFromAccount }
  return {
    display_name: nameFromAccount,
    opportunities: [],
    interests: [],
    direction: '',
    education_stage: null,
    background: '',
    resume: null,
    resume_document_id: null,
  }
}

export function stepIndex(step: string | undefined) {
  return wizardSteps.findIndex((candidate) => candidate === step)
}

export function editValues(index: number, draft: ProfileDraft) {
  if (index === 0) return resumeChoice.parse(draft)
  if (index === 1) return background.parse(draft)
  return goals.parse(draft)
}
