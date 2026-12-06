/**
 * Open roles read off a company's own careers page. As with founders, the model's
 * answer is only a claim: each role must come with a quote that appears on the
 * page, contains the title, and the title must look like a job.
 */

export const careerPaths = ['/careers', '/jobs', '/careers/', '/join-us', '/work-with-us'] as const

export type ClaimedRole = { title: string; location: string | null; quote: string }
export type Role = { title: string; location: string | null }

const roleWords = /\b(engineer|developer|designer|manager|analyst|intern|internship|lead|head|director|sales|marketing|executive|associate|specialist|scientist|architect|consultant|officer|recruiter|writer|support|operations|product|data|devops|sre|qa|tester|accountant|researcher|strategist|coordinator|representative|trainee|apprentice|fellow|founding|growth|content|designer|administrator|programmer|technician|counsel|partner)\b/i
const notAJob = /^(careers?|jobs?|open (roles|positions|jobs)|view (all )?(jobs|roles|openings|positions)|apply( now)?|join (us|our team)|we('| a)re hiring|current openings|no (open )?(roles|positions)|life at .*|culture|benefits|our team|learn more|read more|submit|send your (cv|resume)|register|login|sign in)$/i
const flat = (text: string) => text.toLowerCase().replace(/[‘’`]/g, "'").replace(/[“”]/g, '"').replace(/\s+/g, ' ').trim()

export function verifyRoles(claimed: ClaimedRole[], text: string): Role[] {
  const haystack = flat(text)
  const seen = new Set<string>()
  const out: Role[] = []
  for (const item of claimed.slice(0, 80)) {
    if (!item || typeof item.title !== 'string' || typeof item.quote !== 'string') continue
    const title = item.title.replace(/\s+/g, ' ').trim()
    const quote = item.quote.replace(/\s+/g, ' ').trim()
    const location = typeof item.location === 'string' && item.location.trim() ? item.location.replace(/\s+/g, ' ').trim().slice(0, 120) : null
    if (title.length < 3 || title.length > 120 || notAJob.test(title) || !roleWords.test(title)) continue
    if (quote.length < title.length || quote.length > 400 || !haystack.includes(flat(quote)) || !flat(quote).includes(flat(title))) continue
    const key = `${flat(title)}|${flat(location ?? '')}`
    if (seen.has(key)) continue
    seen.add(key)
    out.push({ title, location })
  }
  return out.slice(0, 40)
}

/** A stable id for a role, so the same listing is the same row on every visit. */
export async function roleId(title: string, location: string | null): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-1', new TextEncoder().encode(`${flat(title)}|${flat(location ?? '')}`))
  return [...new Uint8Array(digest)].slice(0, 8).map((b) => b.toString(16).padStart(2, '0')).join('')
}
