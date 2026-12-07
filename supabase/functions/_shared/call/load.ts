import { admin, HttpError } from '../http.ts'
import type { Resume } from '../resume/schema.ts'
import { buildEvidence, type CallInput } from './evidence.ts'

export type Persona = { name: string; title: string | null; bio: string | null; company: string }

/** The student's own outreach in a stage where a call is likely, with everything a brief may be built from. */
export async function loadCall(userId: string, outreachId: string) {
  const { data: row } = await admin.from('outreach')
    .select('id, stage, job_id, reply_text, startup_id, startup_founders!inner(full_name, title, bio), startups!inner(name, one_liner, description, industry, city)')
    .eq('id', outreachId).eq('user_id', userId).maybeSingle()
  if (!row) throw new HttpError(404, 'not_found', 'We couldn’t find that email.')
  if (row.stage !== 'replied' && row.stage !== 'call') throw new HttpError(409, 'wrong_stage', 'Call prep opens once a founder has replied.')
  const joined = row as unknown as { startup_founders: CallInput['founder']; startups: CallInput['startup'] }
  const founder = joined.startup_founders
  const startup = joined.startups
  const { data: profile } = await admin.from('candidate_profiles').select('display_name, resume').eq('user_id', userId).maybeSingle()

  const { data: open } = await admin.from('startup_jobs').select('id, title, skills, role, min_experience, location')
    .eq('startup_id', row.startup_id).is('closed_at', null).order('first_seen_at', { ascending: false }).limit(40)
  const jobs = (open ?? []).sort((a, b) => Number(b.id === row.job_id) - Number(a.id === row.job_id) || (b.skills?.length ?? 0) - (a.skills?.length ?? 0)).slice(0, 6)

  const input: CallInput = {
    display_name: profile?.display_name || 'the student', resume: (profile?.resume as Resume | null) ?? null, founder, startup,
    jobs: jobs.map((job) => ({ title: job.title, skills: job.skills ?? [], role: job.role, min_experience: job.min_experience, location: job.location })),
    reply: row.reply_text ?? '',
  }
  return { row, input, evidence: buildEvidence(input), persona: { name: founder.full_name, title: founder.title, bio: founder.bio, company: startup.name } satisfies Persona }
}
