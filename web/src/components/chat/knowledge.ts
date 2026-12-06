/**
 * What the site assistant knows. Tone rules for every answer:
 * plain words, short sentences, honest about limits, no hype, no em dashes.
 * Answers come only from this file, so the assistant can't make things up.
 */
export type Page = { label: string; href: string; group: 'Pages' | 'Product' | 'Trust' }

export const pages: Page[] = [
  { label: 'How it works', href: '/#how-it-works', group: 'Pages' },
  { label: 'Features', href: '/#features', group: 'Pages' },
  { label: 'For founders', href: '/#founders', group: 'Pages' },
  { label: 'FAQ', href: '/#faq', group: 'Pages' },
  { label: 'Sign up', href: '/signup', group: 'Pages' },
  { label: 'Sign in', href: '/login', group: 'Pages' },
  { label: 'Sources', href: '/#features', group: 'Product' },
  { label: 'Projects', href: '/#features', group: 'Product' },
  { label: 'Public profile', href: '/#agents', group: 'Product' },
  { label: 'Where data comes from', href: '/#data', group: 'Trust' },
  { label: 'Founder opt-out', href: '/#founders', group: 'Trust' },
]

export type Answer = { q: string; keywords: string[]; a: string }

export const answers: Answer[] = [
  {
    q: 'What is Standout?',
    keywords: ['what', 'standout123', 'about', 'is this', 'do'],
    a: 'Standout helps you write to founders of Indian startups you actually want to work at. You add your CV, we rank founders by why they fit you and why you fit them, and we draft a short email where every personal line has a source. You review it and you send it.',
  },
  {
    q: 'Does it send emails for me?',
    keywords: ['send', 'auto', 'automatic', 'spam', 'bulk'],
    a: 'No. Nothing goes to a founder without your click.',
  },
  {
    q: 'How do you keep emails true?',
    keywords: ['source', 'true', 'proof', 'evidence', 'hallucinate', 'fake', 'claim', 'receipt'],
    a: 'Every personal line in a draft links to its source: the line in your CV and the founder\'s public page, with the date we checked it. If a line has no source, it gets flagged before you can send.',
  },
  {
    q: 'Where do the founders come from?',
    keywords: ['data', 'database', 'source', 'founders', 'linkedin', 'scrape', 'where'],
    a: 'From public sources that allow it: the YC directory, Wikidata, company websites, public job boards and government company records checked by hand. We do not use LinkedIn, Crunchbase or anything whose terms forbid it. Every fact shows its source and date.',
  },
  {
    q: 'How do you find founder emails?',
    keywords: ['email', 'find', 'verify', 'address', 'bounce', 'cost'],
    a: 'We learn each company\'s email pattern from addresses it publishes, check the mail server, and label every address verified, likely, catch-all, unknown or invalid. Unknown addresses are blocked. The method costs about $0 per 1,000 founders done ourselves, or about $6 with a paid fallback.',
  },
  {
    q: 'Is it free?',
    keywords: ['price', 'pricing', 'free', 'cost', 'pay', 'money'],
    a: 'Yes, free for students. It runs on open models and free tiers, so there is no card and no API key needed.',
  },
  {
    q: 'Which AI models do you use?',
    keywords: ['ai', 'model', 'llm', 'gpt', 'open', 'gemma', 'qwen', 'ollama'],
    a: 'Open models only, like Gemma and Qwen, run through Ollama or a free open-model endpoint. The model writes from facts we give it. It never decides your ranking; that is plain arithmetic you can inspect.',
  },
  {
    q: 'What are projects?',
    keywords: ['project', 'build', 'portfolio', 'gift'],
    a: 'For a startup you really want, Standout suggests three small things you could build in a weekend, based on their public job posts, docs or open issues. Ship one, and your email offers something instead of asking for something.',
  },
  {
    q: 'I am a founder. Can I opt out?',
    keywords: ['founder', 'opt', 'remove', 'unsubscribe', 'stop', 'privacy'],
    a: 'Yes. Enter your email on the founder opt-out page and no one can write to you through Standout again. We also cap how many first emails any founder gets per month, across all users.',
  },
  {
    q: 'Is my CV safe?',
    keywords: ['cv', 'resume', 'safe', 'privacy', 'delete', 'secure'],
    a: 'Your CV is stored privately and only used to draft your emails. You can export or delete everything from Settings at any time.',
  },
]

export const FALLBACK =
  "I don't know that one yet, and I'd rather not guess. Try asking about sources, founder data, emails or pricing."

export function findAnswer(input: string): Answer | null {
  const text = input.toLowerCase()
  let best: Answer | null = null
  let bestScore = 0
  for (const a of answers) {
    const score = a.keywords.reduce((s, k) => (text.includes(k) ? s + k.length : s), 0)
    if (score > bestScore) {
      best = a
      bestScore = score
    }
  }
  return bestScore >= 3 ? best : null
}
