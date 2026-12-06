/** Reading what a company itself publishes: addresses on its pages, its robots rules, and who runs its mail. */

/** Cloudflare hides addresses in data-cfemail="<hex>"; the first byte is the XOR key. The page shows them to every visitor. */
export function decodeCloudflare(hex: string): string | null {
  if (!/^[0-9a-f]{4,}$/i.test(hex) || hex.length % 2) return null
  const key = parseInt(hex.slice(0, 2), 16)
  let out = ''
  for (let i = 2; i < hex.length; i += 2) out += String.fromCharCode(parseInt(hex.slice(i, i + 2), 16) ^ key)
  return out
}

const addressPattern = /[a-z0-9][a-z0-9._%+-]{0,63}@[a-z0-9-]+(?:\.[a-z0-9-]+)+/gi
const assetSuffix = /\.(png|jpe?g|gif|svg|webp|css|js|woff2?|ico|mp4)$/i

/** Addresses on this company's own domain (or a subdomain) found in a page. Lowercased, deduplicated. */
export function extractEmails(html: string, domain: string): string[] {
  const text = html.replace(/data-cfemail="([0-9a-f]+)"/gi, (_, hex: string) => ` ${decodeCloudflare(hex) ?? ''} `)
    .replace(/&#(?:x40|64);|&commat;|%40/gi, '@').replace(/&#46;|&period;/gi, '.')
  const found = new Set<string>()
  const suffix = `.${domain.toLowerCase()}`
  for (const raw of text.match(addressPattern) ?? []) {
    const email = raw.toLowerCase().replace(/[.]+$/, '')
    const host = email.slice(email.indexOf('@') + 1)
    if (assetSuffix.test(email) || /@\d+x\./.test(email)) continue
    if (host === domain.toLowerCase() || host.endsWith(suffix)) found.add(email)
  }
  return [...found]
}

/** Whether robots.txt lets a generic crawler fetch this path. A missing or empty file allows everything. */
export function robotsAllows(robots: string | null, path: string, agent = 'standoutbot'): boolean {
  if (!robots) return true
  let applies = false
  let specific = false
  const rules: { allow: boolean; path: string; specific: boolean }[] = []
  for (const line of robots.split(/\r?\n/)) {
    const clean = line.replace(/#.*$/, '').trim()
    const colon = clean.indexOf(':')
    if (colon < 0) continue
    const key = clean.slice(0, colon).trim().toLowerCase()
    const value = clean.slice(colon + 1).trim()
    if (key === 'user-agent') {
      const ua = value.toLowerCase()
      applies = ua === '*' || agent.includes(ua) || ua.includes(agent)
      specific = applies && ua !== '*'
    } else if (applies && (key === 'allow' || key === 'disallow') && value !== '') {
      rules.push({ allow: key === 'allow', path: value, specific })
    }
  }
  const usable = rules.some((rule) => rule.specific) ? rules.filter((rule) => rule.specific) : rules
  let verdict: { allow: boolean; length: number } | null = null
  for (const rule of usable) {
    const pattern = new RegExp(`^${rule.path.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\\\$$/, '$')}`)
    if (pattern.test(path) && (!verdict || rule.path.length > verdict.length || (rule.path.length === verdict.length && rule.allow))) {
      verdict = { allow: rule.allow, length: rule.path.length }
    }
  }
  return verdict ? verdict.allow : true
}

export type Provider = 'google' | 'microsoft' | 'zoho' | 'gateway' | 'other' | 'none'

export function providerOf(mxHosts: string[]): Provider {
  if (mxHosts.length === 0) return 'none'
  const hosts = mxHosts.join(' ').toLowerCase()
  if (/google\.com|googlemail\.com/.test(hosts)) return 'google'
  if (/outlook\.com|protection\.outlook|office365/.test(hosts)) return 'microsoft'
  if (/zoho\.(com|in|eu)|zohomail/.test(hosts)) return 'zoho'
  if (/pphosted|mimecast|barracuda|messagelabs|proofpoint|ironport|trendmicro/.test(hosts)) return 'gateway'
  return 'other'
}
