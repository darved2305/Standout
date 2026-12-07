/**
 * Readers for the public sources behind the startup database. Everything here
 * is a pure function of a response, so it can be tested on real payloads.
 *
 *  - yc-oss (github.com/yc-oss/api): every launched YC company, rebuilt daily.
 *  - ycombinator.com/companies/<slug> and /jobs: founders and live openings.
 *    robots.txt allows these pages; we fetch them slowly and identify ourselves.
 *  - Greenhouse, Lever and Ashby public job-board APIs: openings a company
 *    posts on its own board.
 */

export type StartupStatus = 'active' | 'inactive' | 'acquired' | 'public'

export type ListedStartup = {
  source: 'yc'
  source_id: string
  slug: string
  name: string
  website: string | null
  domain: string | null
  logo_url: string | null
  one_liner: string | null
  description: string | null
  industry: string | null
  industries: string[]
  tags: string[]
  locations: string | null
  team_size: number | null
  batch: string | null
  stage: string | null
  status: StartupStatus
  is_hiring: boolean
  source_url: string | null
}

export type Founder = { source_id: string; full_name: string; title: string | null; bio: string | null; avatar_url: string | null; linkedin_url: string | null; twitter_url: string | null }

export type Job = {
  source: 'yc' | 'greenhouse' | 'lever' | 'ashby' | 'smartrecruiters'
  external_id: string
  title: string
  role: string | null
  employment_type: string | null
  location: string | null
  remote: boolean
  salary: string | null
  equity: string | null
  min_experience: string | null
  skills: string[]
  url: string
  posted_at: string | null
}

const clip = (value: unknown, max: number): string | null => {
  if (typeof value !== 'string') return null
  const text = value.replace(/\s+/g, ' ').trim()
  return text ? [...text].slice(0, max).join('') : null
}

/** Only https URLs are stored; anything else is dropped. */
/** Like httpsUrl, but drops S3's expiring signature: YC's images are public without it, and the signed link dies within an hour. */
export function imageUrl(value: unknown): string | null {
  const url = httpsUrl(value)
  if (!url) return null
  const parsed = new URL(url)
  if (!parsed.searchParams.has('X-Amz-Signature')) return url
  parsed.search = ''
  return parsed.href
}

export function httpsUrl(value: unknown): string | null {
  if (typeof value !== 'string' || !value.trim()) return null
  try {
    const url = new URL(value.trim().startsWith('http') ? value.trim() : `https://${value.trim()}`)
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return null
    // "https://company/thumb/missing.png" is YC's placeholder with its host stripped: no real host has no dot.
    if (!url.hostname.includes('.') || /\/missing\.(png|jpg|svg)$/i.test(url.pathname)) return null
    url.protocol = 'https:'
    return url.href
  } catch {
    return null
  }
}

export function domainOf(website: string | null): string | null {
  if (!website) return null
  try { return new URL(website).hostname.replace(/^www\./, '').toLowerCase() } catch { return null }
}

const strings = (value: unknown): string[] => Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string' && item.trim() !== '').map((item) => item.trim()).slice(0, 30) : []

const statusOf = (value: unknown): StartupStatus => {
  const s = String(value ?? '').toLowerCase()
  return s === 'active' ? 'active' : s === 'acquired' ? 'acquired' : s === 'public' ? 'public' : 'inactive'
}

export function isIndian(company: { regions?: unknown; all_locations?: unknown }): boolean {
  const regions = Array.isArray(company.regions) ? company.regions : []
  return regions.some((region) => region === 'India') || /\bIndia\b/.test(String(company.all_locations ?? ''))
}

/** One yc-oss company, if it is based in India. */
export function fromYcOss(company: Record<string, unknown>): ListedStartup | null {
  if (!isIndian(company)) return null
  const slug = String(company.slug ?? '').toLowerCase()
  const name = clip(company.name, 200)
  if (!/^[a-z0-9][a-z0-9-]{0,99}$/.test(slug) || !name) return null
  const website = httpsUrl(company.website)
  const team = Number(company.team_size)
  return {
    source: 'yc', source_id: String(company.id ?? slug), slug, name, website, domain: domainOf(website),
    logo_url: imageUrl(company.small_logo_thumb_url), one_liner: clip(company.one_liner, 500),
    description: clip(company.long_description, 6000), industry: clip(company.industry, 120),
    industries: strings(company.industries), tags: strings(company.tags), locations: clip(company.all_locations, 300),
    team_size: Number.isFinite(team) && team >= 0 ? Math.round(team) : null, batch: clip(company.batch, 60), stage: clip(company.stage, 60),
    status: statusOf(company.status), is_hiring: company.isHiring === true, source_url: httpsUrl(company.url),
  }
}

/* YC pages ------------------------------------------------------------------ */

function decodeEntities(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#\d+|quot|amp|lt|gt|apos|#39);/gi, (_, entity: string) => {
    const e = entity.toLowerCase()
    if (e === 'quot') return '"'
    if (e === 'amp') return '&'
    if (e === 'lt') return '<'
    if (e === 'gt') return '>'
    if (e === 'apos' || e === '#39') return "'"
    const code = e.startsWith('#x') ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10)
    return Number.isFinite(code) ? String.fromCodePoint(code) : ''
  })
}

/** The page's embedded data (Inertia "data-page" attribute). */
export function ycPageProps(html: string): Record<string, unknown> | null {
  const match = html.match(/data-page="([^"]+)"/)
  if (!match) return null
  try {
    const page = JSON.parse(decodeEntities(match[1]))
    return page?.props && typeof page.props === 'object' ? page.props : null
  } catch {
    return null
  }
}

export function ycCompanyDetails(props: Record<string, unknown>) {
  const company = (props.company ?? {}) as Record<string, unknown>
  const founders: Founder[] = (Array.isArray(company.founders) ? company.founders : [])
    .filter((f: Record<string, unknown>) => f && f.is_active !== false && typeof f.full_name === 'string' && f.full_name.trim())
    .slice(0, 12)
    .map((f: Record<string, unknown>) => ({
      source_id: String(f.user_id ?? f.full_name),
      full_name: clip(f.full_name, 200)!,
      title: clip(f.title, 200),
      bio: clip(f.founder_bio, 4000),
      avatar_url: imageUrl(f.avatar_thumb_url),
      linkedin_url: httpsUrl(f.linkedin_url),
      twitter_url: httpsUrl(f.twitter_url),
    }))
  const year = Number(company.year_founded)
  return {
    founders,
    patch: {
      logo_url: imageUrl(company.logo_url) ?? imageUrl(company.small_logo_url),
      city: clip(company.city, 120),
      year_founded: Number.isInteger(year) && year >= 1950 && year <= 2100 ? year : null,
      linkedin_url: httpsUrl(company.linkedin_url),
      twitter_url: httpsUrl(company.twitter_url),
      github_url: httpsUrl(company.github_url),
    },
  }
}

const remotePattern = /\bremote\b|work from home|\bwfh\b/i

const units: Record<string, number> = { minute: 60e3, hour: 3600e3, day: 86400e3, week: 7 * 86400e3, month: 30 * 86400e3, year: 365 * 86400e3 }

/** YC shows ages like "3 days", "about 1 hour" or "over 2 years". ISO dates pass through. */
export function postedAt(value: unknown, now = Date.now()): string | null {
  if (typeof value !== 'string' || !value.trim()) return null
  if (/^\d{4}-\d{2}-\d{2}/.test(value) && !Number.isNaN(Date.parse(value))) return new Date(value).toISOString()
  const text = value.toLowerCase()
  if (/less than a minute|just now/.test(text)) return new Date(now).toISOString()
  const match = text.match(/(\d+|an?)\s+(minute|hour|day|week|month|year)s?/)
  if (!match) return null
  const amount = /^an?$/.test(match[1]) ? 1 : Number(match[1])
  return new Date(now - amount * units[match[2]]).toISOString()
}

export function ycJobs(props: Record<string, unknown>, companyUrl: string): Job[] {
  const postings = Array.isArray(props.jobPostings) ? props.jobPostings : []
  return postings.slice(0, 100).flatMap((job: Record<string, unknown>) => {
    const title = clip(job.title, 300)
    const url = httpsUrl(job.url ? new URL(String(job.url), companyUrl).href : null) ?? httpsUrl(job.applyUrl)
    if (!title || !url || job.id === undefined) return []
    const location = clip(job.location, 300)
    const skills = Array.isArray(job.skills)
      ? job.skills.map((skill: unknown) => typeof skill === 'string' ? skill : (skill as { name?: string })?.name).filter((s): s is string => Boolean(s)).slice(0, 20)
      : []
    return [{
      source: 'yc' as const, external_id: String(job.id), title, role: clip(job.prettyRole ?? job.role, 120),
      employment_type: clip(job.type, 60), location, remote: remotePattern.test(location ?? ''),
      salary: clip(job.salaryRange, 120), equity: clip(job.equityRange, 120), min_experience: clip(job.minExperience, 120),
      skills, url, posted_at: postedAt(job.createdAt),
    }]
  })
}

/* Company job boards -------------------------------------------------------- */

const indiaPlaces = /\b(india|bengaluru|bangalore|mumbai|delhi|new delhi|gurgaon|gurugram|noida|pune|hyderabad|chennai|kolkata|ahmedabad|jaipur|kochi|chandigarh|indore|coimbatore)\b/i

export type Provider = 'greenhouse' | 'lever' | 'ashby' | 'smartrecruiters'

export function boardUrl(provider: Provider, slug: string): string {
  if (provider === 'smartrecruiters') return `https://api.smartrecruiters.com/v1/companies/${slug}/postings?limit=100`
  if (provider === 'greenhouse') return `https://boards-api.greenhouse.io/v1/boards/${slug}/jobs`
  if (provider === 'lever') return `https://api.lever.co/v0/postings/${slug}?mode=json`
  return `https://api.ashbyhq.com/posting-api/job-board/${slug}`
}

/** Board slugs worth trying for a company: its YC slug and its domain name. */
export function boardSlugs(slug: string, domain: string | null): string[] {
  const root = domain?.split('.')[0] ?? ''
  return [...new Set([slug, slug.replace(/-/g, ''), root].filter((value) => /^[a-z0-9-]{2,60}$/.test(value)))].slice(0, 3)
}

export function boardJobs(provider: Provider, body: unknown): Job[] {
  const out: Job[] = []
  if (provider === 'smartrecruiters') {
    for (const job of ((body as { content?: Record<string, unknown>[] })?.content ?? []).slice(0, 300)) {
      const loc = (job.location ?? {}) as Record<string, unknown>
      const title = clip(job.name, 300)
      const company = (job.company as { identifier?: string } | undefined)?.identifier
      const url = httpsUrl(company && job.id ? `https://jobs.smartrecruiters.com/${company}/${job.id}` : null)
      const location = clip(loc.fullLocation ?? [loc.city, loc.country].filter(Boolean).join(', '), 300)
      if (title && url) out.push({ source: 'smartrecruiters', external_id: String(job.id), title, role: clip((job.department as { label?: string } | undefined)?.label, 120), employment_type: clip((job.typeOfEmployment as { label?: string } | undefined)?.label, 60), location, remote: loc.remote === true || remotePattern.test(location ?? ''), salary: null, equity: null, min_experience: null, skills: [], url, posted_at: postedAt(job.releasedDate) })
    }
  } else if (provider === 'greenhouse') {
    for (const job of ((body as { jobs?: Record<string, unknown>[] })?.jobs ?? []).slice(0, 300)) {
      const title = clip(job.title, 300); const url = httpsUrl(job.absolute_url)
      const location = clip((job.location as { name?: string })?.name, 300)
      if (title && url) out.push({ source: 'greenhouse', external_id: String(job.id), title, role: null, employment_type: null, location, remote: remotePattern.test(location ?? ''), salary: null, equity: null, min_experience: null, skills: [], url, posted_at: postedAt(job.updated_at) })
    }
  } else if (provider === 'lever') {
    for (const job of (Array.isArray(body) ? body : []).slice(0, 300) as Record<string, unknown>[]) {
      const categories = (job.categories ?? {}) as Record<string, unknown>
      const title = clip(job.text, 300); const url = httpsUrl(job.hostedUrl)
      const location = clip(categories.location, 300)
      if (title && url) out.push({ source: 'lever', external_id: String(job.id), title, role: clip(categories.team, 120), employment_type: clip(categories.commitment, 60), location, remote: remotePattern.test(`${location} ${job.workplaceType ?? ''}`), salary: null, equity: null, min_experience: null, skills: [], url, posted_at: typeof job.createdAt === 'number' ? new Date(job.createdAt).toISOString() : null })
    }
  } else {
    for (const job of ((body as { jobs?: Record<string, unknown>[] })?.jobs ?? []).slice(0, 300)) {
      if (job.isListed === false) continue
      const title = clip(job.title, 300); const url = httpsUrl(job.jobUrl)
      const location = clip(job.location, 300)
      if (title && url) out.push({ source: 'ashby', external_id: String(job.id), title, role: clip(job.department ?? job.team, 120), employment_type: clip(job.employmentType, 60), location, remote: job.isRemote === true || remotePattern.test(location ?? ''), salary: null, equity: null, min_experience: null, skills: [], url, posted_at: postedAt(job.publishedAt) })
    }
  }
  return out
}

/**
 * A board only belongs to a company if it is clearly the same team: at least
 * one opening is in India, since every company here is Indian. This stops a
 * same-named foreign company's board from being attached.
 */
export function boardMatches(jobs: Job[]): boolean {
  return jobs.length > 0 && jobs.some((job) => indiaPlaces.test(job.location ?? ''))
}

/* Peak XV portfolio ------------------------------------------------------------
 * peakxv.com/companies/<slug> pages are server-rendered and list a company's
 * website, sector, founding year, region and founders (with the LinkedIn link
 * the firm itself publishes). Its robots.txt allows crawling.
 */

export type PortfolioCompany = {
  slug: string; name: string; website: string | null; domain: string | null; logo_url: string | null; description: string | null
  industry: string | null; year_founded: number | null; stage: string | null; regions: string[]; linkedin_url: string | null; founders: Founder[]
}

/** Company page URLs listed in the firm's sitemap. */
export function portfolioSlugs(sitemapXml: string): string[] {
  const slugs = [...sitemapXml.matchAll(/<loc>https:\/\/www\.peakxv\.com\/companies\/([a-z0-9][a-z0-9-]{0,99})<\/loc>/g)].map((m) => m[1])
  return [...new Set(slugs)]
}

const stripTags = (html: string) => decodeEntities(html.replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim()

/** Splits the company header into its labelled blocks ("Website", "sector", "Founders" ...). */
function metaBlocks(html: string): Map<string, string> {
  const blocks = new Map<string, string>()
  const tags = [...html.matchAll(/<div class="text-style-tagline[^"]*">([^<]+)<\/div>/g)]
  tags.forEach((tag, i) => {
    const end = i + 1 < tags.length ? tags[i + 1].index! : html.length
    blocks.set(tag[1].trim().toLowerCase(), html.slice(tag.index! + tag[0].length, end))
  })
  return blocks
}

export function parsePortfolioPage(html: string, slug: string): PortfolioCompany | null {
  const start = html.indexOf('<main')
  if (start < 0) return null
  const header = html.slice(start, html.indexOf('</header>', start) > 0 ? html.indexOf('</header>', start) : undefined)
  const name = clip(stripTags(header.match(/<h1[^>]*>([\s\S]*?)<\/h1>/)?.[1] ?? ''), 200)
  if (!name) return null
  const blocks = metaBlocks(header)
  const listText = (label: string) => [...(blocks.get(label)?.matchAll(/<div[^>]*>([^<]+)<\/div>/g) ?? [])].map((m) => decodeEntities(m[1]).trim()).filter(Boolean)
  const year = Number(listText('founded')[0])
  const website = httpsUrl(blocks.get('website')?.match(/href="(https?:[^"]+)"/)?.[1])
  const founders: Founder[] = []
  for (const item of (blocks.get('founders') ?? '').split(/role="listitem"/).slice(1)) {
    const full = clip(stripTags(item.match(/<div>([^<]+)<\/div>/)?.[1] ?? stripTags(item)), 200)
    if (!full || /^founders?$/i.test(full)) continue
    founders.push({
      source_id: `peakxv:${full.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}`, full_name: full, title: 'Founder', bio: null, avatar_url: null,
      linkedin_url: httpsUrl(item.match(/href="(https?:\/\/[^"]*linkedin\.com[^"]*)"/)?.[1]?.replace(/\?.*$/, '')), twitter_url: null,
    })
  }
  return {
    slug, name, website, domain: domainOf(website),
    logo_url: imageUrl(header.match(/<img src="(https:\/\/[^"]+)"[^>]*class="client-info_logo/)?.[1]),
    description: clip(header.match(/<p class="text-size-medium">([\s\S]*?)<\/p>/)?.[1] ? stripTags(header.match(/<p class="text-size-medium">([\s\S]*?)<\/p>/)![1]) : null, 6000),
    industry: listText('sector')[0] ?? null,
    year_founded: Number.isInteger(year) && year >= 1950 && year <= 2100 ? year : null,
    stage: listText('current stage')[0] ?? null,
    regions: listText('region'),
    linkedin_url: httpsUrl(blocks.get('social media')?.match(/href="(https?:\/\/[^"]*linkedin\.com[^"]*)"/)?.[1]),
    founders: [...new Map(founders.map((f) => [f.source_id, f])).values()].slice(0, 12),
  }
}

/** Lowercase, accent-free name for matching the same person across sources. */
export const personKey = (name: string) => name.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\b(dr|mr|ms|mrs|prof)\b\.?/g, '').replace(/[^a-z]+/g, ' ').trim()

/** The best icon a page declares for itself: a touch icon, then a plain icon, then its share image. Relative links are resolved against the page. */
export function iconFromHtml(html: string, pageUrl: string): string | null {
  const head = html.slice(0, 200_000)
  const links = [...head.matchAll(/<link\b[^>]*>/gi)].map((m) => m[0])
  const attr = (tag: string, name: string) => tag.match(new RegExp(`\\b${name}\\s*=\\s*["']([^"']+)["']`, 'i'))?.[1]
  const rel = (pattern: RegExp) => links.find((tag) => pattern.test(attr(tag, 'rel') ?? '') && attr(tag, 'href') && !/\.svg(\?|$)/i.test(attr(tag, 'href')!))
  const candidate = attr(rel(/apple-touch-icon/i) ?? '', 'href') ?? attr(rel(/^(shortcut )?icon$/i) ?? '', 'href')
    ?? head.match(/<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i)?.[1]
  try { return candidate ? imageUrl(new URL(decodeEntities(candidate), pageUrl).href) : null } catch { return null }
}

/* Career boards linked from a company's own site ------------------------------ */

export type Ats = { provider: 'greenhouse' | 'lever' | 'ashby' | 'smartrecruiters'; slug: string }

/** Job boards a page links to. Exact slugs beat guessing from the company name. */
export function atsFromHtml(html: string): Ats[] {
  const found: Ats[] = []
  const add = (provider: Ats['provider'], slug: string | undefined) => {
    if (slug && /^[a-z0-9][a-z0-9_-]{1,60}$/i.test(slug) && !['embed', 'js', 'jobs', 'careers', 'v1'].includes(slug.toLowerCase()) && !found.some((f) => f.provider === provider && f.slug === slug)) found.push({ provider, slug })
  }
  for (const m of html.matchAll(/(?:boards|job-boards)(?:\.eu)?\.greenhouse\.io\/(?:embed\/job_board\?for=)?([a-z0-9_-]+)/gi)) add('greenhouse', m[1])
  for (const m of html.matchAll(/jobs\.(?:eu\.)?lever\.co\/([a-z0-9_-]+)/gi)) add('lever', m[1])
  for (const m of html.matchAll(/jobs\.ashbyhq\.com\/([a-z0-9._%-]+)/gi)) add('ashby', decodeURIComponent(m[1]))
  for (const m of html.matchAll(/(?:careers|jobs)\.smartrecruiters\.com\/([a-z0-9_-]+)/gi)) add('smartrecruiters', m[1])
  return found
}

/* Stellaris Venture Partners portfolio ------------------------------------------
 * stellarisvp.com/portfolio/<slug>: an India-focused fund, so every page is
 * treated as an Indian company. Its pages name the founders but give no
 * profile links or location.
 */

export function stellarisSlugs(sitemapXml: string): string[] {
  return [...new Set([...sitemapXml.matchAll(/<loc>https:\/\/www\.stellarisvp\.com\/portfolio\/([a-z0-9][a-z0-9-]{0,99})<\/loc>/g)].map((m) => m[1]))]
}

export function parseStellarisPage(html: string, slug: string): PortfolioCompany | null {
  const name = clip(stripTags(html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/)?.[1] ?? ''), 200)
  if (!name) return null
  const lines = decodeEntities(html.replace(/<(script|style|svg)[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]+>/g, '\n')).split('\n').map((l) => l.replace(/\s+/g, ' ').trim()).filter(Boolean)
  const at = (pattern: RegExp, from = 0) => lines.findIndex((line, i) => i >= from && pattern.test(line))
  const nameAt = lines.indexOf(name)
  const founderAt = at(/^founders?$/i, Math.max(nameAt, 0))
  const partneredAt = at(/^partnered$/i, Math.max(founderAt, 0))
  const founders: Founder[] = founderAt < 0 ? [] : lines.slice(founderAt + 1, partneredAt > founderAt ? partneredAt : founderAt + 6)
    .filter((line) => /^[\p{L}][\p{L}'’. -]{2,60}$/u.test(line) && line.split(' ').length >= 2 && !/^(no items found|co-investor|stellaris team)/i.test(line))
    .map((full) => ({ source_id: `stellaris:${full.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}`, full_name: clip(full, 200)!, title: 'Founder', bio: null, avatar_url: null, linkedin_url: null, twitter_url: null }))
  const website = httpsUrl(html.match(/aria-label="company website"[^>]*href="(https?:[^"]+)"/)?.[1] ?? html.match(/href="(https?:[^"]+)"[^>]*aria-label="company website"/)?.[1])
  const stageAt = at(/stage$/i, Math.max(nameAt, 0))
  const sector = nameAt >= 0 && lines[nameAt + 1] && !/^https?:/.test(lines[nameAt + 1]) ? lines[nameAt + 1] : null
  const tagline = founderAt > 0 && !/^no items found/i.test(lines[founderAt - 1]) ? lines[founderAt - 1] : null
  return {
    slug, name, website, domain: domainOf(website), logo_url: null, description: clip(tagline, 6000), industry: clip(sector, 120), year_founded: null,
    stage: stageAt >= 0 ? clip(lines[stageAt + 1], 60) : null, regions: ['India'],
    linkedin_url: httpsUrl(html.match(/aria-label="LinkedIn"[^>]*href="(https?:\/\/[^"]*linkedin\.com[^"]*)"/)?.[1]),
    founders: [...new Map(founders.map((f) => [f.source_id, f])).values()].slice(0, 12),
  }
}

export const portfolioSources = {
  peakxv: { label: 'Peak XV', sitemap: 'https://www.peakxv.com/sitemap.xml', page: (slug: string) => `https://www.peakxv.com/companies/${slug}`, slugs: portfolioSlugs, parse: parsePortfolioPage },
  stellaris: { label: 'Stellaris', sitemap: 'https://www.stellarisvp.com/sitemap.xml', page: (slug: string) => `https://www.stellarisvp.com/portfolio/${slug}`, slugs: stellarisSlugs, parse: parseStellarisPage },
} as const
export type PortfolioSource = keyof typeof portfolioSources
