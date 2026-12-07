import { mentions, plain, wordCount, type Fact } from './compose.ts'

/**
 * Instant checks on a draft: pure rules, no model. The browser runs them on
 * every edit and the server runs the same code when it saves a result, so the
 * score a student sees is the score we store.
 */

export type Draft = { subject: string; body: string }
export type LintContext = { facts: Fact[]; founder: string; company: string }
/** A mechanical edit: each `find` is replaced by `with`, once, in the body. */
export type Fix = { label: string; edits: { find: string; with: string }[] }
export type CheckId = 'length' | 'subject' | 'reading' | 'ask' | 'easy_yes' | 'specific' | 'opening' | 'flattery' | 'links' | 'template'
export type Check = { id: CheckId; label: string; ok: boolean; note: string; fix?: Fix }
export type Lint = { checks: Check[]; passed: number; total: number }

export const WORD_TARGET = 120
export const WORD_LIMIT = 200
const SECONDS_LIMIT = 40
const WORDS_PER_SECOND = 3.5

const norm = (value: string) => value.toLowerCase().replace(/[’‘]/g, "'").normalize('NFKD').replace(/[̀-ͯ]/g, '')
const tokens = (value: string) => norm(value).split(/[^a-z0-9+#]+/).filter(Boolean)
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`
const quoted = (items: string[]) => items.map((item) => `“${item}”`).join(', ')

const mainText = (body: string) => body.split(/\n\s*--\s*\n/)[0]

/** The sentences that say something: no greeting, no sign-off. */
export function sentencesOf(body: string): string[] {
  const lines = mainText(body).split('\n').map((line) => line.trim()).filter(Boolean)
  if (lines[0]) lines[0] = lines[0].replace(/^(hi|hello|hey|dear)\b[^,\n]{0,40}(,|\n|$)\s*/i, '')
  while (lines.length && (!lines[lines.length - 1] || (wordCount(lines[lines.length - 1]) <= 3 && !/[.!?]$/.test(lines[lines.length - 1])))) lines.pop()
  return lines.join('\n').split(/(?<=[.!?])\s+|\n+/).map((sentence) => sentence.trim()).filter(Boolean)
}

const ASK = /\?|\b(could|would|can|will) (you|we|i)\b|\bare you (open|free|able|available)\b|\bopen to\b|\blet me know\b|\bi'?d (love|like) to (chat|talk|connect|hear|learn|meet)\b|\bplease\b/i
const YES_NO_QUESTION = /^(would|could|can|is|are|do|does|will|did|may|might|should|have|has)\b|\bopen to\b/i
const EASY_REPLY = /\b(one[- ]line|one[- ]word|yes or no|just reply|a quick (yes|reply))\b/i
const STOCK_OPENER = /^(i hope (this|you)|hope (this|you)|my name is|i am writing to|i'm writing to|i wanted to reach out|i'm reaching out|i am reaching out|i came across|to whom it may concern|i(?: am|'m) an? [^.]{0,30}\b(student|undergrad\w*)\b)/i
const FLATTERY = /\b(amazing|incredible|awesome|fantastic|inspiring|inspirational|impressive|groundbreaking|revolutionary|visionary|brilliant|legendary|passionate|huge fan|big fan|dream (?:company|job)|love what you)\b/gi
const FLATTERY_ADJECTIVE = /\b(your|the|this|that|their|its) (amazing|incredible|awesome|fantastic|inspiring|inspirational|impressive|groundbreaking|revolutionary|visionary|brilliant|legendary)(?= )/gi
const STOCK_PHRASES = ['pick your brain', 'passionate about', 'quick question', 'touch base', 'circle back', 'synergy', 'i would love the opportunity', 'i\'d love the opportunity', 'looking forward to hearing', 'give me a chance', 'valuable addition', 'fast learner', 'team player', 'hard-working', 'hardworking', 'hope this email finds', 'i came across your', 'take up your time', 'at your earliest convenience']
const LINK = /(?<![@\w.-])(?:https?:\/\/\S+|www\.\S+|[a-z0-9-]+\.(?:com|io|dev|in|ai|app|co|net|org|me|xyz)\b(?:\/\S*)?)/gi
const BOILERPLATE = /\b(no worries|won'?t follow up|if this isn'?t a fit)\b/i
const GENERIC = new Set(['both', 'background', 'already', 'where', 'based', 'founder', 'company', 'team', 'hiring', 'role', 'asks'])

function specificity(sentences: string[], ctx: LintContext): { specific: number; total: number } {
  const known = new Set(ctx.facts.filter((fact) => fact.side !== 'you').flatMap((fact) => tokens(fact.text)).filter((token) => token.length >= 6 && !plain.has(token) && !GENERIC.has(token)))
  const own = sentences.filter((sentence) => !BOILERPLATE.test(sentence))
  const about = (sentence: string) => (ctx.company && mentions(sentence, ctx.company)) || tokens(sentence).some((token) => known.has(token))
  return { specific: own.filter(about).length, total: own.length }
}

const insertBeforeSignoff = (body: string, line: string): Fix['edits'] => {
  const paragraphs = body.trimEnd().split(/\n\s*\n/)
  const last = paragraphs[paragraphs.length - 1]
  return paragraphs.length > 1 && wordCount(last) <= 3 ? [{ find: last, with: `${line}\n\n${last}` }] : [{ find: last, with: `${last}\n\n${line}` }]
}

export function lintEmail(draft: Draft, ctx: LintContext): Lint {
  const body = draft.body
  const count = wordCount(mainText(body))
  const sentences = sentencesOf(body)
  const checks: Check[] = []
  const add = (check: Check) => checks.push(check)

  add({ id: 'length', label: 'Length', ok: count > 0 && count <= WORD_TARGET,
    note: count === 0 ? 'There is no message yet.' : count <= WORD_TARGET ? `${plural(count, 'word')}, within the ${WORD_TARGET}-word target.` : `${plural(count, 'word')}. Cut ${count - WORD_TARGET} to get under ${WORD_TARGET}.` })

  const subjectWords = wordCount(draft.subject)
  const subjectOk = subjectWords >= 2 && subjectWords <= 8 && draft.subject.trim().length <= 60
  add({ id: 'subject', label: 'Subject', ok: subjectOk,
    note: subjectOk ? `${plural(subjectWords, 'word')}, short enough to read in an inbox.` : subjectWords < 2 ? 'Too short to say anything. Name the role or the team.' : `${plural(subjectWords, 'word')}, ${draft.subject.trim().length} characters. Keep it to 8 words or fewer.` })

  const seconds = Math.round(count / WORDS_PER_SECOND)
  add({ id: 'reading', label: 'Reading time', ok: count > 0 && seconds <= SECONDS_LIMIT,
    note: count === 0 ? 'There is nothing to read yet.' : seconds <= SECONDS_LIMIT ? `About ${seconds} seconds to read.` : `About ${seconds} seconds. Founders skim, so aim for under ${SECONDS_LIMIT}.` })

  const asks = sentences.filter((sentence) => ASK.test(norm(sentence)))
  add({ id: 'ask', label: 'One clear ask', ok: asks.length === 1,
    note: asks.length === 1 ? 'One ask, easy to answer.' : asks.length === 0 ? 'No ask. Say what you want them to do, like a 15-minute chat.' : `${asks.length} asks. Keep one so they know what to answer.` })

  const easy = asks.some((sentence) => wordCount(sentence) <= 25 && YES_NO_QUESTION.test(norm(sentence))) || EASY_REPLY.test(norm(mainText(body)))
  add({ id: 'easy_yes', label: 'Easy to say yes', ok: easy,
    note: easy ? 'They can answer in one line.' : asks.length === 0 ? 'Nothing for them to say yes to.' : 'Make the ask a short yes-or-no question, or tell them one line is enough.',
    ...(!easy && asks.length > 0 ? { fix: { label: 'Add “A one-line reply is all I need.”', edits: insertBeforeSignoff(body, 'A one-line reply is all I need.') } } : {}) })

  const { specific, total } = specificity(sentences, ctx)
  const specificOk = total > 0 && specific * 3 >= total
  add({ id: 'specific', label: 'About them', ok: specificOk,
    note: total === 0 ? 'Nothing here is about them yet.' : specificOk ? `${specific} of ${plural(total, 'sentence')} ${specific === 1 ? 'is' : 'are'} about ${ctx.founder.split(' ')[0] || 'them'} or ${ctx.company || 'the company'}.` : `Only ${specific} of ${plural(total, 'sentence')} ${specific === 1 ? 'is' : 'are'} about them. Add one detail from their site or the role.` })

  const opener = sentences[0]
  const stockOpener = opener !== undefined && STOCK_OPENER.test(norm(opener))
  add({ id: 'opening', label: 'Opening line', ok: opener !== undefined && !stockOpener,
    note: opener === undefined ? 'No opening line yet.' : stockOpener ? 'Starts with a line every cold email starts with. Open with the reason you chose them.' : 'Opens without a stock line.',
    ...(stockOpener ? { fix: { label: 'Remove the first sentence', edits: [{ find: opener, with: '' }] } } : {}) })

  const flattery = [...new Set([...mainText(body).matchAll(FLATTERY)].map((match) => match[0].toLowerCase()))]
  const removable = [...mainText(body).matchAll(FLATTERY_ADJECTIVE)].map((match) => ({ find: match[0], with: match[1] }))
  add({ id: 'flattery', label: 'No flattery', ok: flattery.length === 0,
    note: flattery.length === 0 ? 'No flattery words.' : `${quoted(flattery)} reads as flattery. Say what you actually used or liked instead.`,
    ...(removable.length ? { fix: { label: `Remove ${quoted([...new Set(removable.map((edit) => edit.find.split(' ')[1].toLowerCase()))])}`, edits: removable } } : {}) })

  const links = [...new Set((body.match(LINK) ?? []).map((link) => link.replace(/[.,;:!?)]+$/, '').toLowerCase()))]
  add({ id: 'links', label: 'Links', ok: links.length <= 1,
    note: links.length === 0 ? 'No links.' : links.length === 1 ? 'One link.' : `${links.length} links. Keep the one that shows your best work.` })

  const text = norm(mainText(body))
  const stock = STOCK_PHRASES.filter((phrase) => text.includes(norm(phrase)))
  const words = tokens(mainText(body))
  const grams = words.slice(0, Math.max(0, words.length - 3)).map((_, i) => words.slice(i, i + 4).join(' '))
  const repeated = grams.find((gram, i) => grams.indexOf(gram) !== i)
  add({ id: 'template', label: 'Sounds like you', ok: stock.length < 2 && !repeated,
    note: stock.length >= 2 ? `${quoted(stock.slice(0, 3))} show up in a lot of cold emails.` : repeated ? `“${repeated}” appears twice.` : 'No stock phrases.' })

  return { checks, passed: checks.filter((check) => check.ok).length, total: checks.length }
}

/** Reasons a draft can't be sent as a test at all. Everything else only warns. */
export function blockersOf(draft: Draft): string[] {
  const reasons: string[] = []
  if (!draft.subject.trim()) reasons.push('Add a subject.')
  if (draft.body.trim().length < 20) reasons.push('Write your message.')
  const count = wordCount(mainText(draft.body))
  if (count > WORD_LIMIT) reasons.push(`The message is ${count} words. Cut it below ${WORD_LIMIT}.`)
  return reasons
}

/** Applies a fix to a body. Returns null when the text it targets has since changed. */
export function applyFix(body: string, fix: Fix): string | null {
  let next = body
  for (const edit of fix.edits) {
    if (!next.includes(edit.find)) return null
    next = next.replace(edit.find, () => edit.with)
  }
  return next.replace(/[ \t]+\n/g, '\n').replace(/^[ \t]+/gm, '').replace(/ {2,}/g, ' ').replace(/\n{3,}/g, '\n\n').replace(/^\n+/, '')
}

/** A short fingerprint of a draft, so a saved result can tell whether the text has changed since. */
export function draftHash(draft: Draft): string {
  let hash = 0x811c9dc5
  for (const char of `${draft.subject.trim()}\n${draft.body.trim()}`) hash = Math.imul(hash ^ char.codePointAt(0)!, 0x01000193) >>> 0
  return hash.toString(16).padStart(8, '0')
}
