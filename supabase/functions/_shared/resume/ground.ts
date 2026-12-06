import { urlKey } from './contacts.ts'
import { cleanText, sourceLines, squash, tokens } from './text.ts'

/**
 * Checks that a value comes from the document. A model can only add a value
 * to a profile if the same words appear in the file the student uploaded.
 * This blocks invented employers or skills, and it blocks text planted in a
 * resume to make the model write something else.
 */
export class SourceIndex {
  readonly squashed: string
  readonly tokenSet: Set<string>
  readonly urlKeys: Set<string>
  readonly lines: string[]

  constructor(text: string, links: string[] = []) {
    this.lines = sourceLines(text)
    this.squashed = squash(text)
    this.tokenSet = new Set(tokens(text))
    this.urlKeys = new Set(links.map(urlKey))
  }

  /** "exact": the text appears as written, ignoring case, spacing and punctuation. "close": nearly every word appears. */
  match(value: string): 'exact' | 'close' | null {
    const key = squash(value)
    if (!key) return null
    if (this.squashed.includes(key)) return 'exact'
    const words = tokens(value)
    if (words.length < 3) return null
    const found = words.filter((word) => this.tokenSet.has(word)).length
    return found / words.length >= 0.85 ? 'close' : null
  }

  hasUrl(url: string): boolean {
    const key = urlKey(url)
    if (this.urlKeys.has(key)) return true
    return this.squashed.includes(squash(key))
  }
}

const headingWords = new Set([
  'education', 'academic', 'academics', 'qualification', 'qualifications', 'experience', 'work', 'employment', 'professional',
  'internship', 'internships', 'projects', 'project', 'skills', 'technical', 'technologies', 'tools', 'achievements',
  'awards', 'honors', 'honours', 'certifications', 'certificates', 'courses', 'coursework', 'publications', 'research',
  'leadership', 'positions', 'responsibility', 'responsibilities', 'extracurricular', 'extra', 'curricular', 'activities',
  'volunteering', 'volunteer', 'languages', 'interests', 'hobbies', 'summary', 'profile', 'objective', 'about', 'me',
  'contact', 'details', 'personal', 'information', 'other', 'and', 'of', 'key', 'relevant', 'selected', 'core', 'competencies',
  'strengths', 'references', 'declaration', 'links', 'portfolio', 'scholastic', 'co', 'curricular', 'training', 'trainings',
])

// The last word of a section title: "Selected Engineering Projects", "Professional Experience".
const sectionNouns = new Set(['education', 'experience', 'experiences', 'projects', 'skills', 'achievements', 'awards', 'certifications',
  'certificates', 'publications', 'activities', 'interests', 'hobbies', 'languages', 'internships', 'summary', 'profile', 'objective',
  'responsibility', 'responsibilities', 'leadership', 'volunteering', 'coursework', 'honors', 'honours', 'contributions', 'work', 'employment'])

export function isHeading(line: string): boolean {
  const words = tokens(line)
  if (words.length === 0 || words.length > 5 || /[\d,.;:|@/]/.test(line)) return words.length > 0 && words.length <= 5 && words.every((word) => headingWords.has(word))
  if (words.every((word) => headingWords.has(word))) return true
  // Only a title-styled line counts, so a short sentence like "Built two side projects" is never mistaken for one.
  const titled = line.split(/\s+/).filter(Boolean).every((word) => /^(and|of|&|the|for)$/i.test(word) || /^[\p{Lu}\p{N}]/u.test(word))
  return titled && words.length <= 4 && sectionNouns.has(words[words.length - 1])
}

/** Page numbers, rules and other layout leftovers that carry no information. */
function isNoise(line: string): boolean {
  const text = cleanText(line).trim()
  if (/^page\s*\d+(\s*(of|\/)\s*\d+)?$/i.test(text)) return true
  if (!/[\p{L}\p{N}]/u.test(text)) return true
  return /^\d{1,3}$/.test(text)
}

/**
 * Every line of the source should end up somewhere in the profile. Lines that
 * don't are returned so the student can place them. Nothing is silently lost.
 */
export function unplacedLines(source: SourceIndex, extracted: string[]): string[] {
  const combined = squash(extracted.join('\n'))
  const extractedTokens = new Set(extracted.flatMap(tokens))
  const unplaced: string[] = []
  for (const line of source.lines) {
    if (isNoise(line) || isHeading(line)) continue
    const key = squash(line)
    if (key.length < 3 || combined.includes(key)) continue
    const words = tokens(line)
    if (words.length === 0) continue
    const covered = words.filter((word) => extractedTokens.has(word)).length / words.length
    if (covered >= 0.7) continue
    if (!unplaced.includes(line)) unplaced.push(line)
  }
  return unplaced
}
