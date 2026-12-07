import type { Resume } from '../resume/schema.ts'

/**
 * Everything an outreach email may claim comes from here. Facts about the
 * student come from their resume; facts about the founder and company come from
 * the public pages we synced. The model is given only these facts, and the
 * verifier rejects any draft that says something they don't back up.
 */

export type Fact = { id: string; side: 'you' | 'them' | 'tie'; text: string; source: string }

export type Context = {
  resume: Resume | null
  display_name: string
  direction: string
  founder: { full_name: string; title: string | null; bio: string | null }
  startup: { name: string; one_liner: string | null; industry: string | null; city: string | null; batch: string | null }
  job: { title: string; skills: string[]; url: string } | null
}

export const norm = (value: string) => value.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9+#]+/g, ' ').trim()
export const clip = (value: string, max: number) => { const text = value.replace(/\s+/g, ' ').trim(); return text.length <= max ? text : `${text.slice(0, max - 1).trimEnd()}…` }
const asText = (value: string | null | undefined) => (typeof value === 'string' ? value.trim() : '')

/** Does `haystack` mention `needle` as whole words? Short or generic needles never count. */
export function mentions(haystack: string, needle: string): boolean {
  const n = norm(needle)
  if (n.length < 4) return false
  return ` ${norm(haystack)} `.includes(` ${n} `)
}

export const genericOrgs =new Set(['university', 'college', 'institute', 'school', 'company', 'startup', 'self employed', 'freelance', 'independent'])

export function buildFacts(ctx: Context): Fact[] {
  const facts: Fact[] = []
  const add = (side: Fact['side'], text: string, source: string) => { if (text) facts.push({ id: `f${facts.length + 1}`, side, text: clip(text, 220), source }) }
  const r = ctx.resume
  const bio = asText(ctx.founder.bio)

  // The student.
  const school = r?.education.find((e) => asText(e.institution))
  if (school) add('you', `${asText(school.degree) || 'Studying'}${asText(school.field) ? ` in ${asText(school.field)}` : ''} at ${asText(school.institution)}`, 'Your resume · Education')
  for (const job of (r?.experience ?? []).slice(0, 2)) if (asText(job.organization)) add('you', `${asText(job.title) || 'Worked'} at ${asText(job.organization)}`, 'Your resume · Experience')
  const project = (r?.projects ?? []).find((p) => asText(p.name))
  if (project) add('you', `Built ${asText(project.name)}${project.technologies.length ? ` using ${project.technologies.slice(0, 4).join(', ')}` : ''}${project.highlights[0] ? `: ${project.highlights[0]}` : ''}`, 'Your resume · Projects')
  const win = (r?.achievements ?? []).find((a) => asText(a.title))
  if (win) add('you', asText(win.title), 'Your resume · Achievements')

  // The founder and the company.
  if (ctx.founder.title) add('them', `${ctx.founder.full_name} is ${asText(ctx.founder.title)} of ${ctx.startup.name}`, 'Company page')
  if (ctx.startup.one_liner) add('them', `${ctx.startup.name}: ${asText(ctx.startup.one_liner)}`, 'Company page')
  if (bio) add('them', bio, 'Founder bio')
  if (ctx.job) add('them', `They are hiring: ${ctx.job.title}`, 'Open role')

  // Ties: only things found on both sides.
  const places = [...(r?.education ?? []).map((e) => e.institution), ...(r?.experience ?? []).map((e) => e.organization), ...(r?.activities ?? []).map((a) => a.organization)]
    .map(asText).filter((place) => place && !genericOrgs.has(norm(place)))
  for (const place of new Set(places)) {
    if (bio && mentions(bio, place)) add('tie', `You and ${ctx.founder.full_name} both have ${place} in their background`, 'Your resume and founder bio')
  }
  const home = asText(r?.basics.location)
  if (home && ctx.startup.city && mentions(home, ctx.startup.city)) add('tie', `You are in ${ctx.startup.city}, where ${ctx.startup.name} is based`, 'Your resume and company page')
  if (ctx.job) {
    const mine = new Set([...(r?.skills ?? []).flatMap((s) => s.items), ...(r?.projects ?? []).flatMap((p) => p.technologies)].map(norm))
    const shared = ctx.job.skills.filter((skill) => mine.has(norm(skill)))
    if (shared.length) add('tie', `The ${ctx.job.title} role asks for ${shared.slice(0, 3).join(', ')}, which you already use`, 'Your resume and open role')
  }
  return facts
}

/** Words that may appear without being a fact: sentence furniture, not claims. */
export const plain = new Set(`i i'm i've i'd i'll im ive id hi hello hey dear thanks thank you your yours my me we it its it's this that these those the a an and or but so if then than to of in on at for with from by as is are was were be been am do did does have has had not no yes would could should can will may might what which who whom how why when where while about into over under up out off just also very really more most some any each every other another such only own same too both few many much one two three first second next last new now here there again further once small short quick brief chat call talk email note message role roles team teams work working worked product products company startup founder founders engineer engineering developer design designer data build built building building ship shipped shipping learn learning contribute contributing hire hiring hired join joining interest interested curious exploring explore explored excited love loved like liked want wanted need needed help helping helped happy glad open opening opportunity opportunities intern internship week weeks day days month months minute minutes year years time monday tuesday wednesday thursday friday saturday sunday regards best cheers sincerely warmly thanks! ps follow followup follow-up reply respond response ask asked asking let know please sorry totally fit fits fitting around work-in-progress link links code repo demo github live deployed used using use user users people person someone anyone everything anything something good great strong clear real simple fast easy hard`.split(/\s+/))

export type Draft = { subject: string; body: string }

export function wordCount(text: string) { return (text.match(/[\p{L}\p{N}'’+#.-]+/gu) ?? []).length }

/**
 * Rejects a draft that claims anything the facts don't support. Checks:
 * length, placeholders, the founder's first name, every link, every number, and
 * every capitalised word that isn't at the start of a sentence.
 */
export function verifyDraft(draft: Draft, facts: Fact[], ctx: Context, allowedUrls: string[]): string[] {
  const problems: string[] = []
  const { subject, body } = draft
  if (!subject.trim() || wordCount(subject) > 9) problems.push('subject must be 1–9 words')
  if (/[\r\n]/.test(subject)) problems.push('subject must be one line')
  const main = body.split(/\n\s*\n--\s*\n|\n--\s*\n/)[0]
  if (wordCount(main) > 140) problems.push(`body is ${wordCount(main)} words; the limit is 140`)
  if (wordCount(main) < 25) problems.push('body is too short to say anything')
  if (/[\[\]{}<>]|\bTODO\b|\bplaceholder\b|lorem/i.test(draft.body + draft.subject)) problems.push('contains a placeholder')
  const first = norm(ctx.founder.full_name).split(' ')[0]
  if (first && !norm(body.slice(0, 80)).includes(first)) problems.push('does not greet the founder by first name')

  const corpus = norm([...facts.map((f) => f.text), ctx.display_name, ctx.founder.full_name, ctx.startup.name, ctx.job?.title ?? '', ctx.direction, ...(ctx.job?.skills ?? [])].join(' '))
  const urls = body.match(/https?:\/\/[^\s)>\]]+/gi) ?? []
  const allowed = new Set(allowedUrls.map((u) => u.replace(/\/+$/, '').toLowerCase()))
  for (const url of urls) if (!allowed.has(url.replace(/[.,;:!?]+$/, '').replace(/\/+$/, '').toLowerCase())) problems.push(`link not from your profile: ${url}`)
  if (urls.length > 2) problems.push('too many links')

  const bodyNoUrls = `${subject}\n${body}`.replace(/https?:\/\/\S+/gi, ' ')
  for (const number of new Set(bodyNoUrls.match(/\d[\d,.]*/g) ?? [])) {
    const digits = number.replace(/[,.]+$/, '')
    if (!['5', '10', '15', '20', '30', '1', '2'].includes(digits) && !corpus.includes(norm(digits))) problems.push(`number not in your facts: ${digits}`)
  }
  const sentences = bodyNoUrls.split(/(?<=[.!?])\s+|\n+/)
  for (const sentence of sentences) {
    const words = sentence.split(/\s+/).filter(Boolean)
    words.forEach((word, i) => {
      const clean = word.replace(/^[("'“‘]+|[)"'”’.,;:!?]+$/g, '')
      if (i === 0 || !/^[A-Z][A-Za-z]{2,}/.test(clean)) return
      const token = norm(clean)
      if (!token || plain.has(token) || corpus.split(' ').includes(token) || corpus.includes(token)) return
      problems.push(`name not in your facts: ${clean}`)
    })
  }
  return [...new Set(problems)].slice(0, 8)
}

/** A plain, honest draft built only from facts, used when no model draft passes the verifier. */
export function templateDraft(ctx: Context, facts: Fact[]): Draft {
  const first = ctx.founder.full_name.trim().split(/\s+/)[0]
  const tie = facts.find((f) => f.side === 'tie')
  const proof = facts.find((f) => f.side === 'you' && /^Built /.test(f.text)) ?? facts.find((f) => f.side === 'you' && f.source.includes('Experience')) ?? facts.find((f) => f.side === 'you')
  const hook = tie ? `${tie.text}.` : ctx.startup.one_liner ? `I have been following what ${ctx.startup.name} is doing: ${clip(ctx.startup.one_liner, 120).replace(/\.$/, '')}.` : `I would like to learn more about ${ctx.startup.name}.`
  const proofText = proof ? (/^Built /.test(proof.text) ? `I built ${proof.text.slice(6).split(': ')[0]}` : `Background: ${proof.text}`).replace(/\.$/, '') : ''
  const who = `I'm ${ctx.display_name}${proofText ? `. ${proofText}.` : '.'}`
  const ask = ctx.job ? `I noticed you are hiring for ${ctx.job.title}. Is it open to someone like me, and could I send a few lines on how I would approach it?` : `Would you be open to a 15-minute chat this week?`
  return {
    subject: clip(ctx.job ? `${ctx.job.title} at ${ctx.startup.name}` : `Note for ${ctx.startup.name}`, 60),
    body: `Hi ${first},\n\n${hook} ${who}\n\n${ask}\n\nIf this isn't a fit, no worries, I won't follow up more than once.\n\n${ctx.display_name}`,
  }
}
export { plain }
