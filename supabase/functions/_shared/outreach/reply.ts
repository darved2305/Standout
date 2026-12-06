/**
 * What to do with a founder's reply. A model only classifies the reply and drafts
 * a response; the next step, its due date and the pipeline stage come from fixed
 * rules here, so a strange reply can't make the tool do something odd.
 */

export const intents = ['meeting', 'interested', 'question', 'referral', 'not_now', 'decline', 'auto_reply', 'unclear'] as const
export type Intent = (typeof intents)[number]

export const intentLabel: Record<Intent, string> = {
  meeting: 'Wants to talk', interested: 'Interested', question: 'Asked you something', referral: 'Pointed you to someone',
  not_now: 'Not right now', decline: 'Said no', auto_reply: 'Automatic reply', unclear: 'Unclear',
}

export type NextStep = { stage: 'replied' | 'call' | 'closed'; action: string; dueInDays: number | null }

export function nextStep(intent: Intent): NextStep {
  switch (intent) {
    case 'meeting': return { stage: 'call', action: 'Reply with two times that work and confirm the call', dueInDays: 1 }
    case 'interested': return { stage: 'replied', action: 'Answer with one concrete thing: a link, a short plan or a time', dueInDays: 2 }
    case 'question': return { stage: 'replied', action: 'Answer their question briefly and ask for a short call', dueInDays: 1 }
    case 'referral': return { stage: 'replied', action: 'Thank them, then write to the person they named', dueInDays: 2 }
    case 'not_now': return { stage: 'replied', action: 'Thank them and follow up once, in a month', dueInDays: 30 }
    case 'decline': return { stage: 'closed', action: 'Thank them and move on', dueInDays: null }
    case 'auto_reply': return { stage: 'replied', action: 'Wait for the person to return, then follow up once', dueInDays: 7 }
    case 'unclear': return { stage: 'replied', action: 'Read it again and reply with a short question', dueInDays: 2 }
  }
}

/** A date in YYYY-MM-DD, `days` after `from`. */
export function dueDate(days: number | null, from = new Date()): string | null {
  if (days === null) return null
  const date = new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth(), from.getUTCDate() + days))
  return date.toISOString().slice(0, 10)
}

export function parseIntent(value: unknown): Intent {
  return typeof value === 'string' && (intents as readonly string[]).includes(value) ? (value as Intent) : 'unclear'
}

/**
 * A suggested reply is shown for the student to edit, but it still may not
 * promise or claim things: no links, no numbers that aren't in the exchange.
 */
export function checkSuggestion(suggestion: string, exchange: string): string | null {
  const text = suggestion.trim()
  if (text.length < 10 || text.length > 900) return null
  if (/https?:\/\/|www\.|@\w+\.\w+|[\[\]{}<>]/i.test(text)) return null
  const known = exchange.toLowerCase()
  for (const number of text.match(/\d[\d,.:]*/g) ?? []) {
    const digits = number.replace(/[,.:]+$/, '')
    if (!['1', '2', '15', '20', '30'].includes(digits) && !known.includes(digits.toLowerCase())) return null
  }
  return text
}

/** A rough read of a reply with no model: used only when none is available. Order matters: the clearest signals first. */
export function guessIntent(reply: string): Intent {
  const text = reply.toLowerCase()
  if (/out of (the )?office|automatic reply|auto-?reply|on (annual )?leave|will (be )?(back|return)/.test(text)) return 'auto_reply'
  if (/\b(not (hiring|a fit|looking|interested)|no (open )?(roles|openings|positions)|unfortunately|can'?t help|pass on this|not able to)\b/.test(text)) return 'decline'
  if (/not right now|reach out (again|later)|(next|few) (month|quarter|year)|after (the )?(holidays|launch|funding)|circle back/.test(text)) return 'not_now'
  if (/\b(talk to|speak with|reach out to|connect with|loop in|introduc(e|ing)) [a-z]+/.test(text) && /\b(cc|cc'd|copied|his|her|their)\b|@/.test(text)) return 'referral'
  if (/\b(call|chat|meet(ing)?|zoom|calendar|slot|available|free (on|at)|catch up)\b/.test(text)) return 'meeting'
  if (text.includes('?')) return 'question'
  if (/\b(interested|sounds good|happy to|love to|great|thanks for (reaching|writing|sharing))\b/.test(text)) return 'interested'
  return 'unclear'
}
