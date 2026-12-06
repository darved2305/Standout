/**
 * Reading a company's own about/team page for its founders. The page text is
 * given to a model, but nothing the model says is trusted on its own: every
 * person must come with a quote that really appears in the page, contains
 * their name, and gives a leadership title.
 */

export const teamPaths = ['/about', '/about-us', '/team', '/our-team', '/company', '/founders', '/'] as const

const decode = (text: string) => text
  .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#0?39;|&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>')
  .replace(/&#(\d+);/g, (_, n: string) => String.fromCodePoint(Number(n)))

/** Visible text of a page, one line per block, without scripts, styles or markup. */
export function pageText(html: string, limit = 12_000): string {
  const body = html.replace(/<(script|style|noscript|svg|template)[\s\S]*?<\/\1>/gi, ' ').replace(/<!--[\s\S]*?-->/g, ' ')
  return decode(body.replace(/<\/(p|div|li|h[1-6]|section|article|tr|br)>|<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, ' '))
    .split('\n').map((line) => line.replace(/\s+/g, ' ').trim()).filter((line) => line.length > 1).join('\n').slice(0, limit)
}

export type Claimed = { name: string; title: string; quote: string }
export type Person = { name: string; title: string; quote: string }

const leadership = /\b(co-?founder|founder|ceo|chief executive|cto|chief technology|coo|chief operating|cpo|chief product|managing director|\bmd\b|owner|president|founding)\b/i
const flat = (text: string) => text.toLowerCase().replace(/[‘’`]/g, "'").replace(/[“”]/g, '"').replace(/\s+/g, ' ').trim()

/** Names look like names: 2–5 words of letters, not a role or a company phrase. */
export function plausibleName(name: string): boolean {
  const clean = name.trim()
  if (clean.length < 4 || clean.length > 60 || /[0-9@/\\:_<>{}]/.test(clean)) return false
  const words = clean.split(/\s+/)
  if (words.length < 2 || words.length > 5) return false
  if (!words.every((word) => /^[\p{L}][\p{L}'’.-]*$/u.test(word))) return false
  return !/\b(team|founders?|our|the|about|careers|company|ceo|cto|inc|ltd|pvt|llp|private|limited)\b/i.test(clean)
}

/**
 * "Founder - Heroku" or "CEO, Qodex" names someone else's company: a testimonial, an
 * investor or an advisor. Returns the organisation named right after the title, if any.
 */
export function organisationAfterTitle(quote: string): string | null {
  const match = quote.match(/(?:co-?founder|founder|ceo|cto|coo|cpo|chief [a-z]+ officer|managing director|\bmd\b|owner|president)\s*(?:&\s*(?:ceo|cto|coo|md|founder)\s*)?(?:[-–—,|@:(]|\bat\b|\bof\b)\s*([\p{L}0-9][\p{L}0-9 .&'’-]{0,40})/iu)
  return match ? match[1].trim() : null
}

const bare = (text: string) => text.toLowerCase().replace(/\b(inc|ltd|llp|pvt|private|limited|technologies|labs|ai|co|corp)\b/g, '').replace(/[^a-z0-9]+/g, '')

/** Keeps only the people the page itself backs up. */
export function verifyPeople(claimed: Claimed[], text: string, company: string): Person[] {
  const haystack = flat(text)
  const seen = new Set<string>()
  const out: Person[] = []
  for (const item of claimed.slice(0, 20)) {
    if (!item || typeof item.name !== 'string' || typeof item.title !== 'string' || typeof item.quote !== 'string') continue
    const name = item.name.replace(/\s+/g, ' ').trim()
    const quote = item.quote.replace(/\s+/g, ' ').trim()
    const key = flat(name)
    if (!plausibleName(name) || seen.has(key) || quote.length < 8 || quote.length > 300) continue
    if (flat(name).split(' ').join(' ') === flat(company)) continue
    if (!haystack.includes(flat(quote))) continue
    if (!flat(quote).includes(key) && !flat(quote).includes(key.split(' ').slice(-1)[0] ?? '#')) continue
    // The title must be shown by the page's own words, not only claimed by the model.
    if (!leadership.test(item.title) || !leadership.test(quote)) continue
    const org = organisationAfterTitle(quote)
    if (org && bare(org) && !bare(org).includes(bare(company)) && !bare(company).includes(bare(org))) continue
    seen.add(key)
    out.push({ name, title: item.title.replace(/\s+/g, ' ').trim().slice(0, 120), quote })
  }
  return out
}
