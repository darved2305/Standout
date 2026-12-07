import type { Brief } from './types.ts'

/** The brief as plain text to paste into a notes app. */
export function briefAsNotes(brief: Brief, header: { founder: string; company: string }): string {
  const section = (title: string, lines: string[]) => (lines.length ? `${title}\n${lines.join('\n')}` : '')
  return [
    `Call with ${header.founder}, ${header.company}`,
    section('WHO YOU ARE TALKING TO', brief.who.map((w) => `- ${w.fact} (${w.source})`)),
    section('WHAT THE COMPANY DOES', brief.company ? [brief.company] : []),
    section('WHAT THEY WANT TO LEARN ABOUT YOU', brief.they_want.map((w) => `- ${w.point} They may ask: ${w.ask}`)),
    section('YOUR THREE STORIES', brief.stories.map((s, i) => `${i + 1}. ${s.entry}: "${s.line}"\n   ${s.angle}`)),
    section('QUESTIONS TO ASK THEM', brief.questions.map((q, i) => `${i + 1}. ${q.question}`)),
    section('WHAT TO AVOID', brief.avoid.map((a) => `- ${a}`)),
  ].filter(Boolean).join('\n\n')
}
