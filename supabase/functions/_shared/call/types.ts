/** What is stored for a call brief and a practice call. Every value passed the checks in verify.ts. */

export type Brief = {
  who: { fact: string; source: string; quote: string }[]
  company: string
  they_want: { point: string; ask: string; source: string }[]
  stories: { entry: string; line: string; angle: string }[]
  questions: { question: string; source: string }[]
  avoid: string[]
  notes: string[]
}

export type Topic = { kind: 'ask' | 'story'; text: string }

export type Feedback = { answered: 'yes' | 'partly' | 'no'; example: string | null; suggest: string | null; tighten: string }
export type Turn = { question: string; answer?: string; feedback?: Feedback }
export type Summary = { went_well: string; fix: string }

export const QUESTIONS_PER_CALL = 5
