import type { Profile } from '@/lib/profile/model'
import { genericOrgs, mentions } from '../../../../supabase/functions/_shared/outreach/compose.ts'
import type { Startup } from './match.ts'
import { norm } from './text.ts'

/**
 * How much a shared thing is worth depends on how few founders have it.
 *
 *   rarity(count, total) = ln((total + 1) / (count + 1)) / ln(total + 1)
 *
 * That is inverse frequency with add-one smoothing, scaled to 0..1: a thing
 * everyone has scores 0, a thing one founder in a thousand has scores about 0.9.
 * `count` is at least 1 (the founder who shares it). With fewer than
 * `minSample` founders to compare against there is nothing to learn from, so
 * every thing counts as 0.5. A tie is worth its kind's points times
 * `floor + (1 - floor) * rarity`, so even a common tie keeps a fifth of its value.
 */
export const RARITY = { floor: 0.2, minSample: 30, rareAt: 5 }
export const KIND_POINTS = { school: 8, employer: 8, city: 5, skill: 3, interest: 3 } as const
export type Kind = keyof typeof KIND_POINTS

export function rarity(count: number, total: number): number {
  if (!(total >= RARITY.minSample)) return 0.5
  const seen = Math.min(Math.max(count, 1), total)
  return Math.log((total + 1) / (seen + 1)) / Math.log(total + 1)
}

export const multiplier = (count: number, total: number) => RARITY.floor + (1 - RARITY.floor) * rarity(count, total)

export function tiePoints(kind: string, count: number, total: number): number {
  return Object.hasOwn(KIND_POINTS, kind) ? KIND_POINTS[kind as Kind] * multiplier(count, total) : 0
}

/** Set only when there is enough data to call something rare. */
export function rareNote(count: number, total: number, noun: 'founder' | 'company', what = 'this'): string | undefined {
  if (total < RARITY.minSample || count > RARITY.rareAt) return undefined
  const n = Math.max(count, 1)
  return noun === 'founder' ? `Only ${n} ${n === 1 ? 'founder here shares' : 'founders here share'} ${what}` : `Only ${n} ${n === 1 ? 'company here asks' : 'companies here ask'} for ${what}`
}

export type Entity = { kind: Kind; label: string; variants: string[] }
export type Tie = { kind: Kind; label: string; count: number; total: number; points: number }

const institutes = [['indian institute of technology', 'iit'], ['national institute of technology', 'nit'], ['indian institute of management', 'iim'], ['international institute of information technology', 'iiit']] as const
const cities = [['bengaluru', 'bangalore'], ['gurugram', 'gurgaon'], ['mumbai', 'bombay'], ['chennai', 'madras'], ['kolkata', 'calcutta'], ['delhi', 'new delhi'], ['pune', 'poona']]

/**
 * The names a place goes by. Only rewrites that are always right: the full
 * name of an IIT, NIT, IIM or IIIT and its short form ("IIT Bombay"). Forms
 * like "IIT-B" are not guessed, since the letter alone is ambiguous.
 */
export function variants(name: string): string[] {
  const text = name.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
  const out = new Set([text])
  for (const [full, short] of institutes) {
    if (text.startsWith(`${full} `)) out.add(`${short} ${text.slice(full.length + 1)}`)
    else if (text.startsWith(`${short} `) && text.length > short.length + 3) out.add(`${full} ${text.slice(short.length + 1)}`)
  }
  const jsLess = name.replace(/\.?js$/i, '')
  if (jsLess !== name && jsLess.length >= 4) out.add(jsLess.toLowerCase())
  return [...out]
}

const cityKey = (city: string) => { const text = norm(city); return cities.find((names) => names.includes(text))?.[0] ?? text }
const inCity = (home: string, city: string) => (cities.find((names) => names.includes(norm(city))) ?? [norm(city)]).some((name) => mentions(home, name))

/** Everything on the student's resume that a founder's bio could also mention. */
export function studentEntities(profile: Profile | null): Entity[] {
  const resume = profile?.resume
  if (!resume) return []
  const seen = new Set<string>()
  const out: Entity[] = []
  const add = (kind: Kind, label: string | null | undefined) => {
    const text = label?.trim()
    if (!text || genericOrgs.has(norm(text))) return
    const names = variants(text)
    if (seen.has(names[0])) return
    seen.add(names[0])
    out.push({ kind, label: text, variants: names })
  }
  for (const school of resume.education) add('school', school.institution)
  for (const place of [...resume.experience.map((job) => job.organization), ...resume.activities.map((activity) => activity.organization)]) add('employer', place)
  for (const skill of [...resume.skills.flatMap((group) => group.items), ...resume.projects.flatMap((project) => project.technologies)].slice(0, 60)) add('skill', skill)
  for (const interest of (resume.interests ?? []).slice(0, 20)) add('interest', interest)
  return out
}

export type Index = {
  tiesOf: Map<string, Tie[]>
  /** Companies with open roles that ask for each skill, keyed by `norm(skill)`. */
  asked: Map<string, number>
  withRoles: number
}

/**
 * One pass over every founder and company. A tie is a student entity found in
 * a founder's own bio (the same whole-word matching the email facts use), or
 * the student's city. Counts only cover founders we can check: those with a bio
 * for schools, employers, skills and interests, and those with a known city for cities.
 */
export function buildIndex(startups: Startup[], profile: Profile | null): Index {
  const entities = studentEntities(profile)
  const home = profile?.resume?.basics.location?.trim() ?? ''
  const people = startups.flatMap((startup) => startup.startup_founders.map((founder) => ({ founder, startup })))
  const withBio = people.filter(({ founder }) => founder.bio?.trim())
  const located = people.filter(({ startup }) => startup.city)
  const perCity = new Map<string, number>()
  for (const { startup } of located) perCity.set(cityKey(startup.city!), (perCity.get(cityKey(startup.city!)) ?? 0) + 1)

  const found = new Map<string, Entity[]>()
  const counts = new Map<Entity, number>()
  for (const { founder } of withBio) {
    for (const entity of entities) {
      if (!entity.variants.some((name) => mentions(founder.bio!, name))) continue
      found.set(founder.id, [...found.get(founder.id) ?? [], entity])
      counts.set(entity, (counts.get(entity) ?? 0) + 1)
    }
  }

  const tiesOf = new Map<string, Tie[]>()
  for (const { founder, startup } of people) {
    const ties: Tie[] = (found.get(founder.id) ?? []).map((entity) => {
      const count = counts.get(entity) ?? 1
      return { kind: entity.kind, label: entity.label, count, total: withBio.length, points: tiePoints(entity.kind, count, withBio.length) }
    })
    if (home && startup.city && inCity(home, startup.city)) {
      const count = perCity.get(cityKey(startup.city)) ?? 1
      ties.push({ kind: 'city', label: startup.city, count, total: located.length, points: tiePoints('city', count, located.length) })
    }
    if (ties.length) tiesOf.set(founder.id, ties.sort((a, b) => b.points - a.points || a.label.localeCompare(b.label)))
  }

  const asked = new Map<string, number>()
  let withRoles = 0
  for (const startup of startups) {
    if (!startup.startup_jobs.length) continue
    withRoles++
    for (const skill of new Set(startup.startup_jobs.flatMap((job) => job.skills.map(norm)))) if (skill) asked.set(skill, (asked.get(skill) ?? 0) + 1)
  }
  return { tiesOf, asked, withRoles }
}

const cache = new WeakMap<Startup[], WeakMap<object, Index>>()
const noProfile = {}

/** The index for one startup list and one student, kept until either changes. */
export function indexFor(startups: Startup[], profile: Profile | null): Index {
  const byProfile = cache.get(startups) ?? new WeakMap<object, Index>()
  cache.set(startups, byProfile)
  const key = profile ?? noProfile
  const known = byProfile.get(key)
  if (known) return known
  const built = buildIndex(startups, profile)
  byProfile.set(key, built)
  return built
}

/** `who` is the founder's name where the card doesn't already say whose it is. */
export function tieText(tie: Tie, startupName: string, who: string | null): string {
  switch (tie.kind) {
    case 'school': case 'employer': return `You ${who ? `and ${who} ` : ''}both have ${tie.label} in your background`
    case 'city': return `You are in ${tie.label}, where ${startupName} is based`
    case 'skill': return `${who ? `${who}’s` : 'Their'} bio mentions ${tie.label}, which is on your resume`
    case 'interest': return `${who ? `${who}’s` : 'Their'} bio mentions ${tie.label}, one of your interests`
  }
}
