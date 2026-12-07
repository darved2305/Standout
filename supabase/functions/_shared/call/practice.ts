import { corpusOf, type Evidence } from './evidence.ts'
import { QUESTIONS_PER_CALL, type Brief, type Feedback, type Summary, type Topic, type Turn } from './types.ts'
import { problemWith, shares } from './verify.ts'

/**
 * The rules of a practice call that don't depend on a model: which five topics
 * get asked, and whether the founder's next question, the feedback and the
 * summary are supported by the brief, the resume and what the student said.
 */

/** Five topics from the brief: what they want to learn and the student's stories, taking turns. */
export function planTopics(brief: Brief): Topic[] {
  const asks: Topic[] = brief.they_want.map((item) => ({ kind: 'ask', text: item.ask }))
  const stories: Topic[] = brief.stories.map((story) => ({ kind: 'story', text: storyQuestion(story.entry) }))
  const plan: Topic[] = []
  for (let i = 0; plan.length < QUESTIONS_PER_CALL && (i < asks.length || i < stories.length); i++) {
    for (const topic of [asks[i], stories[i]]) if (topic && plan.length < QUESTIONS_PER_CALL) plan.push(topic)
  }
  return plan
}

export function storyQuestion(entry: string): string {
  return entry.startsWith('Project: ') ? `Tell me about your project ${entry.slice(9)}.` : `Tell me about your time at ${entry.split(' at ').slice(1).join(' at ')}.`
}

const answerCorpus = (evidence: Evidence, turns: Turn[], answer = '') => corpusOf(evidence, [...turns.flatMap((t) => [t.question, t.answer ?? '']), answer])

type RawFeedback = { answered?: unknown; used_example?: unknown; example_line_id?: unknown; suggest_line_id?: unknown; tighten?: unknown }

/** Feedback is kept only if its example is a real resume line the answer actually draws on. */
export function verifyFeedback(value: unknown, evidence: Evidence, turns: Turn[], question: string, answer: string): Feedback | { problem: string } {
  const raw = (value && typeof value === 'object' ? value : {}) as RawFeedback
  if (raw.answered !== 'yes' && raw.answered !== 'partly' && raw.answered !== 'no') return { problem: 'answered must be yes, partly or no' }
  const why = problemWith(raw.tighten, answerCorpus(evidence, turns, answer), { fact: false, max: 40 })
  if (why) return { problem: `tighten ${why}` }
  const cited = evidence.lines.find((l) => l.id === raw.example_line_id)
  const example = raw.used_example === true && cited && shares(answer, `${cited.entry} ${cited.text}`, 2, 5) ? `${cited.entry}: ${cited.text}` : null
  const idea = evidence.lines.find((l) => l.id === raw.suggest_line_id)
  const suggest = !example && idea && shares(`${question} ${answer}`, `${idea.entry} ${idea.text}`) ? `${idea.entry}: ${idea.text}` : null
  return { answered: raw.answered, example, suggest, tighten: (raw.tighten as string).trim() }
}

/** The founder's next question, or null if it isn't a question or names something nobody gave. */
export function verifyQuestion(value: unknown, evidence: Evidence, turns: Turn[], answer = ''): string | null {
  return problemWith(value, answerCorpus(evidence, turns, answer), { fact: false, max: 45, question: true }) ? null : (value as string).trim()
}

export function verifySummary(value: unknown, evidence: Evidence, turns: Turn[]): Summary | null {
  const raw = (value && typeof value === 'object' ? value : {}) as { went_well?: unknown; fix?: unknown }
  const corpus = answerCorpus(evidence, turns)
  if (problemWith(raw.went_well, corpus, { fact: false, max: 60 }) || problemWith(raw.fix, corpus, { fact: false, max: 60 })) return null
  return { went_well: (raw.went_well as string).trim(), fix: (raw.fix as string).trim() }
}

/** A summary built from the feedback already given, for when the model's own doesn't pass. */
export function summaryFromTurns(turns: Turn[]): Summary {
  const answered = turns.filter((t) => t.feedback)
  const examples = answered.filter((t) => t.feedback!.example).length
  const direct = answered.filter((t) => t.feedback!.answered === 'yes').length
  const wentWell = examples ? `You used a real example from your resume in ${examples} of ${answered.length} answers` : `You answered ${answered.length} questions`
  const weakest = answered.find((t) => !t.feedback!.example) ?? answered[answered.length - 1]
  return {
    went_well: `${wentWell}, and answered the question directly ${direct} ${direct === 1 ? 'time' : 'times'}.`,
    fix: weakest?.feedback ? weakest.feedback.tighten : 'Keep each answer to one example and one result.',
  }
}

