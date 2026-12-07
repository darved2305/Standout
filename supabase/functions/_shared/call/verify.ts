import { clip, norm, plain, wordCount } from '../outreach/compose.ts'
import { corpusOf, entries, type Corpus, type Evidence } from './evidence.ts'
import type { Brief } from './types.ts'

/**
 * Checks what a model wrote against the evidence it was given. A fact may not
 * name a person, product, number or common noun the evidence doesn't contain; a
 * question must be built from the source it cites. Items that fail are dropped,
 * never repaired, so what is shown is what the data supports.
 */

export const targets = { who: 3, they_want: 3, stories: 3, questions: 5, avoid: 3 } as const
export const maxima = { ...targets, they_want: 4 } as const
export type Section = keyof typeof targets

const glue = new Set(`about after again against because before being below between both cannot could doing during either every first found great having might never other others should since still their theirs there these they them those through under until using very want wants what when where which while whose with within without would your yours often usually likely probably maybe whether really around across along among another anything everything something someone people things thing makes made make making take takes taking give gives given goes going gets getting think thinks know knows like likes need needs look looks looking tell talk talks show shows ready clear close early late quite rather much many more most less least same different simple small large major better best good great strong weak right wrong sure true false whole part parts next last later today tomorrow week weeks month months years year day days time times back ahead behind inside outside beyond above`.split(/\s+/))

const smallNumbers = new Set(['1', '2', '3', '4', '5', '10', '15', '20', '30', '60', '90'])

/** What a text names that the corpus doesn't hold: capitalised names, numbers, and uncommon words. */
export function unsupported(value: string, corpus: Corpus): { names: string[]; numbers: string[]; words: string[] } {
  const bare = value.replace(/https?:\/\/\S+/gi, ' ')
  const names: string[] = []
  const numbers = [...new Set(bare.match(/\d[\d,.]*/g) ?? [])].map((n) => n.replace(/[,.]+$/, '')).filter((n) => !smallNumbers.has(n) && !corpus.norm.includes(norm(n)))
  for (const sentence of bare.split(/(?<=[.!?])\s+|\n+/)) {
    sentence.split(/\s+/).filter(Boolean).forEach((word, i) => {
      const clean = word.replace(/^[("'“‘]+|[)"'”’.,;:!?]+$/g, '')
      if (i === 0 || !/^[A-Z][A-Za-z]{2,}/.test(clean)) return
      const token = norm(clean)
      if (token && !plain.has(token) && !corpus.tokens.has(token) && !corpus.norm.includes(token)) names.push(clean)
    })
  }
  const words = [...new Set(norm(bare).split(' '))].filter((token) => token.length >= 5 && !/\d/.test(token) && !plain.has(token) && !glue.has(token) && !corpus.stems.has(token.slice(0, 5)))
  return { names: [...new Set(names)], numbers, words }
}

const stems = (value: string, length = 4) => new Set(norm(value).split(' ').filter((t) => t.length >= length && !plain.has(t) && !glue.has(t)).map((t) => t.slice(0, length)))
/** Does `value` use at least `need` meaningful words (of `length` letters or more) from `source`? */
export const shares = (value: string, source: string, need = 1, length = 4) => { const mine = stems(source, length); return [...stems(value, length)].filter((stem) => mine.has(stem)).length >= need }

export type Check = { fact: boolean; max: number; question?: boolean }
/** Why a text can't be shown, or null when it can. */
export function problemWith(value: unknown, corpus: Corpus, check: Check): string | null {
  if (typeof value !== 'string' || !value.trim()) return 'empty'
  const words = wordCount(value)
  if (words > check.max) return `too long (${words} words, the limit is ${check.max})`
  if (/https?:|www\.|@\w|[\[\]{}<>]|\bTODO\b/i.test(value)) return 'has a link or placeholder'
  if (check.question && !value.trim().endsWith('?')) return 'is not a question'
  const found = unsupported(value, corpus)
  if (found.names.length) return `names something not in the data: ${found.names.slice(0, 3).join(', ')}`
  if (found.numbers.length) return `has a number not in the data: ${found.numbers.slice(0, 3).join(', ')}`
  if (check.fact && found.words.length > 2) return `says things the data doesn't: ${found.words.slice(0, 4).join(', ')}`
  return null
}

type Raw = { who?: { fact?: unknown; source_id?: unknown }[]; company?: unknown; they_want?: { point?: unknown; ask?: unknown; source_id?: unknown }[]; stories?: { line_id?: unknown; angle?: unknown }[]; questions?: { question?: unknown; source_id?: unknown }[]; avoid?: unknown[] }
export type Verified = { brief: Brief; problems: string[] }

const empty = (): Brief => ({ who: [], company: '', they_want: [], stories: [], questions: [], avoid: [], notes: [] })
const same = (a: string, b: string) => { const x = stems(a); const y = stems(b); const common = [...x].filter((s) => y.has(s)).length; return common > 0 && common / Math.min(x.size, y.size) > 0.7 }

export function verifyBrief(value: unknown, evidence: Evidence, replyText: string): Verified {
  const raw = (value && typeof value === 'object' ? value : {}) as Raw
  const corpus = corpusOf(evidence)
  const brief = empty()
  const problems: string[] = []
  const reject = (section: string, item: unknown, why: string) => problems.push(`${section}: "${clip(typeof item === 'string' ? item : '', 70)}" ${why}`)
  const source = (id: unknown) => evidence.sources.find((s) => s.id === id)
  const array = <T,>(item: T[] | undefined) => (Array.isArray(item) ? item : [])

  for (const item of array(raw.who)) {
    const src = source(item.source_id)
    const why = !src ? 'cites a source that does not exist' : problemWith(item.fact, corpus, { fact: true, max: 30 }) ?? (shares(item.fact as string, src.text) ? null : 'is not about the source it cites')
    if (why) reject('who', item.fact, why)
    else if (!brief.who.some((w) => same(w.fact, item.fact as string))) brief.who.push({ fact: (item.fact as string).trim(), source: src!.label, quote: clip(src!.text, 220) })
  }

  const why = problemWith(raw.company, corpus, { fact: true, max: 70 })
  if (why) reject('company', raw.company, why)
  else brief.company = (raw.company as string).trim()

  for (const item of array(raw.they_want)) {
    const src = source(item.source_id)
    const bad = !src ? 'cites a source that does not exist' : problemWith(item.point, corpus, { fact: false, max: 28 }) ?? problemWith(item.ask, corpus, { fact: false, max: 40, question: true }) ?? (shares(`${item.point} ${item.ask}`, src.text) ? null : 'is not about the source it cites')
    if (bad) reject('they_want', item.point, bad)
    else if (!brief.they_want.some((w) => same(w.point, item.point as string))) brief.they_want.push({ point: (item.point as string).trim(), ask: (item.ask as string).trim(), source: src!.label })
  }

  const used = new Set<string>()
  for (const item of array(raw.stories)) {
    const line = evidence.lines.find((l) => l.id === item.line_id)
    const bad = !line ? 'points to a resume line that does not exist' : used.has(line.entry) ? 'repeats a project or job already used' : problemWith(item.angle, corpus, { fact: false, max: 45 })
    if (bad) reject('stories', item.angle, bad)
    else { used.add(line!.entry); brief.stories.push({ entry: line!.entry, line: line!.text, angle: (item.angle as string).trim() }) }
  }

  for (const item of array(raw.questions)) {
    const src = source(item.source_id)
    const bad = !src ? 'cites a source that does not exist' : problemWith(item.question, corpus, { fact: false, max: 40, question: true }) ?? (shares(item.question as string, src.text) ? null : 'is generic: it does not use anything from the source it cites')
    if (bad) reject('questions', item.question, bad)
    else if (!brief.questions.some((q) => same(q.question, item.question as string))) brief.questions.push({ question: (item.question as string).trim(), source: src!.label })
  }

  for (const item of array(raw.avoid)) {
    const bad = problemWith(item, corpus, { fact: false, max: 25 })
    if (bad) reject('avoid', item, bad)
    else if (!brief.avoid.some((a) => same(a, item as string))) brief.avoid.push((item as string).trim())
  }
  return { brief, problems: problems.slice(0, 12) }
}

/** Adds what passed in a later attempt to what already passed, up to each section's maximum. */
export function merge(into: Brief, next: Brief): Brief {
  const out: Brief = { ...into, company: into.company || next.company, notes: [] }
  const add = <T,>(section: Section, key: (item: T) => string, list: T[], more: T[]) => {
    const result = [...list]
    for (const item of more) if (result.length < maxima[section] && !result.some((r) => same(key(r), key(item)))) result.push(item)
    return result
  }
  out.who = add('who', (i) => i.fact, into.who, next.who)
  out.they_want = add('they_want', (i) => i.point, into.they_want, next.they_want)
  out.stories = add('stories', (i) => i.entry, into.stories, next.stories.filter((s) => !into.stories.some((t) => t.entry === s.entry)))
  out.questions = add('questions', (i) => i.question, into.questions, next.questions)
  out.avoid = add('avoid', (i) => i, into.avoid, next.avoid)
  return out
}

export const missing = (brief: Brief): Record<Section, number> => ({
  who: targets.who - brief.who.length, they_want: targets.they_want - brief.they_want.length, stories: targets.stories - brief.stories.length,
  questions: targets.questions - brief.questions.length, avoid: targets.avoid - brief.avoid.length,
})
export const isComplete = (brief: Brief) => !!brief.company && Object.values(missing(brief)).every((n) => n <= 0)

/** Plain sentences telling the student what is thin and why. */
export function notesFor(brief: Brief, evidence: Evidence, hasReply: boolean): string[] {
  const notes: string[] = []
  const have = entries(evidence).length
  if (!hasReply) notes.push('You haven’t saved their reply yet. Paste it on the email page and this brief will use it.')
  if (!evidence.sources.some((s) => s.id.startsWith('j'))) notes.push('No open roles are listed for this company, so the brief leans on what the company says about itself.')
  if (brief.stories.length < targets.stories) notes.push(have < targets.stories ? `Your resume lists ${have === 1 ? 'one project or job' : `${have} projects or jobs`}, so there ${brief.stories.length === 1 ? 'is one story' : `are ${brief.stories.length || 'no'} stories`}. Add more to your profile.` : 'Some stories were left out because they didn’t check out against your resume.')
  const thin = (['who', 'they_want', 'questions', 'avoid'] as const).some((section) => brief[section].length < targets[section]) || !brief.company
  if (thin && evidence.sources.length < 4) notes.push('We hold little public information about this founder and company, so some parts are shorter.')
  else if (thin) notes.push('Some items were left out because they weren’t backed by what we know about them.')
  return notes
}
