import { useEffect, useState } from 'react'
import { supabase } from '@/lib/auth/client'
import { brand, type EmailStatus } from '@/brand/colors'
import { ContactStats } from '@/components/outreach/ContactStats'

type Stats = {
  companies: number; hiring: number; roles: number; founders: number
  bySource: Record<string, number>; founderSource: Record<string, number>; mix: Record<EmailStatus, number>; checked: number
}

const order: EmailStatus[] = ['verified', 'likely', 'risky', 'unknown', 'invalid']

async function load(): Promise<Stats | null> {
  if (!supabase) return null
  const [companies, founders, emails] = await Promise.all([
    supabase.from('startups').select('backers, open_jobs').limit(5000),
    supabase.from('startup_founders').select('source').limit(20000),
    supabase.from('founder_emails').select('status').limit(20000),
  ])
  if (companies.error || founders.error || emails.error) return null
  const bySource: Record<string, number> = {}
  for (const row of companies.data) for (const backer of row.backers.length ? row.backers : ['Other']) bySource[backer] = (bySource[backer] ?? 0) + 1
  const founderSource: Record<string, number> = {}
  for (const row of founders.data) founderSource[row.source] = (founderSource[row.source] ?? 0) + 1
  const mix = { verified: 0, likely: 0, risky: 0, unknown: 0, invalid: 0 } as Record<EmailStatus, number>
  for (const row of emails.data) if (row.status in mix) mix[row.status as EmailStatus]++
  return {
    companies: companies.data.length, hiring: companies.data.filter((c) => c.open_jobs > 0).length, roles: companies.data.reduce((sum, c) => sum + c.open_jobs, 0),
    founders: founders.data.length, bySource, founderSource, mix, checked: emails.data.length,
  }
}

const sourceNames: Record<string, string> = { yc: 'Y Combinator pages', peakxv: 'Peak XV portfolio', stellaris: 'Stellaris portfolio', site: 'Company team pages' }
const pct = (n: number, total: number) => (total ? `${Math.round((n / total) * 100)}%` : '–')

export default function DataMethod() {
  const [stats, setStats] = useState<Stats | null | undefined>(undefined)
  useEffect(() => { document.title = 'Data and method | Standout' }, [])
  useEffect(() => { let active = true; void load().then((s) => { if (active) setStats(s) }); return () => { active = false } }, [])

  return (
    <main className="mx-auto max-w-4xl px-5 pb-20 pt-10 sm:px-8 sm:pt-14">
      <h1 className="display text-4xl leading-[1.08] sm:text-5xl">Data and method</h1>
      <p className="mt-3 max-w-2xl text-[15px] leading-relaxed text-ink-muted">Where the startups and founders come from, how an email address is found and checked, and what it costs. Every number on this page is read from the live database.</p>

      {stats === undefined && <div className="mt-8 h-48 animate-pulse rounded-2xl border border-line-strong bg-canvas" />}
      {stats === null && <p role="alert" className="mt-8 rounded-2xl border border-line-strong bg-canvas p-6 text-sm">We couldn’t load the numbers. Reload to try again.</p>}
      {stats && (
        <>
          <section className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-4" aria-label="Totals">
            {[['Startups', stats.companies], ['Hiring now', stats.hiring], ['Open roles', stats.roles], ['Founders', stats.founders]].map(([label, value]) => (
              <div key={label} className="rounded-2xl border border-line-strong bg-canvas p-4"><p className="text-xs font-medium text-ink-muted">{label}</p><p className="display mt-1 text-3xl">{value}</p></div>
            ))}
          </section>

          <section className="mt-8 grid gap-4 sm:grid-cols-2" aria-label="Sources">
            <div className="rounded-2xl border border-line-strong bg-canvas p-5">
              <h2 className="text-sm font-semibold">Startups by who backs them</h2>
              <ul className="mt-3 space-y-1.5 text-sm">{Object.entries(stats.bySource).sort((a, b) => b[1] - a[1]).map(([name, n]) => <li key={name} className="flex justify-between"><span>{name}</span><span className="font-medium">{n}</span></li>)}</ul>
              <p className="mt-3 text-xs text-ink-subtle">A company in more than one list counts once for each backer.</p>
            </div>
            <div className="rounded-2xl border border-line-strong bg-canvas p-5">
              <h2 className="text-sm font-semibold">Founders by where we found them</h2>
              <ul className="mt-3 space-y-1.5 text-sm">{Object.entries(stats.founderSource).sort((a, b) => b[1] - a[1]).map(([name, n]) => <li key={name} className="flex justify-between"><span>{sourceNames[name] ?? name}</span><span className="font-medium">{n}</span></li>)}</ul>
              <p className="mt-3 text-xs text-ink-subtle">Founders from team pages are stored with the exact sentence that names them.</p>
            </div>
          </section>

          <section className="mt-8 rounded-2xl border border-line-strong bg-canvas p-5" aria-labelledby="mix">
            <h2 id="mix" className="text-sm font-semibold">Founder emails we checked: {stats.checked}</h2>
            {stats.checked === 0 ? <p className="mt-2 text-sm text-ink-muted">No addresses checked yet.</p> : (
              <>
                <div className="mt-3 flex h-3 overflow-hidden rounded-full bg-surface" role="img" aria-label={order.map((s) => `${brand.status[s].label} ${pct(stats.mix[s], stats.checked)}`).join(', ')}>
                  {order.map((s) => <div key={s} style={{ width: `${(stats.mix[s] / stats.checked) * 100}%`, backgroundColor: brand.status[s].fg }} />)}
                </div>
                <ul className="mt-3 grid gap-2 text-sm sm:grid-cols-5">{order.map((s) => (
                  <li key={s} className="rounded-lg bg-surface p-2.5"><span className="text-xs font-medium" style={{ color: brand.status[s].fg }}>{brand.status[s].label}</span><p className="font-semibold">{stats.mix[s]} <span className="font-normal text-ink-muted">· {pct(stats.mix[s], stats.checked)}</span></p></li>
                ))}</ul>
                <p className="mt-3 text-sm text-ink-muted"><strong className="text-ink">{pct(stats.mix.verified + stats.mix.likely, stats.checked)}</strong> are verified or likely, so safe to write to. “Catch-all” (risky) means the company’s mail server accepts any address, so no tool can tell whether it reaches the person.</p>
              </>
            )}
          </section>

          <ContactStats />

          <section className="mt-8 grid gap-6 text-sm leading-relaxed sm:grid-cols-2" aria-label="Method">
            <div>
              <h2 className="font-semibold">How an address is found and checked</h2>
              <ol className="mt-2 list-decimal space-y-1.5 pl-5 text-ink-muted">
                <li>Read the company’s own contact, about, team and careers pages (robots.txt respected, one request a second) for addresses it publishes.</li>
                <li>Look up the domain’s mail servers. No mail server means the address cannot work.</li>
                <li>Learn the naming pattern from a published address, or from a founder the server has already confirmed.</li>
                <li>Ask the mail server whether each likely address exists, without sending anything. One random address per domain shows whether the server accepts everything.</li>
                <li>Keep the best address with its status and the evidence behind it.</li>
              </ol>
            </div>
            <div>
              <h2 className="font-semibold">What it costs per 1,000 founders</h2>
              <p className="mt-2 text-ink-muted"><strong className="text-ink">₹0.</strong> Every step uses free, open tools: public pages, DNS and SMTP. The only requirement is a network that allows outbound port 25 (cloud hosts block it, so this runs on a laptop). Measured on 885 founders over two runs (about 12 minutes each): under 2 seconds per founder, so 1,000 founders take about half an hour.</p>
              <h2 className="mt-4 font-semibold">What it can’t do</h2>
              <ul className="mt-2 list-disc space-y-1 pl-5 text-ink-muted">
                <li>Catch-all domains stay “risky”. Paid verifiers can’t resolve those either.</li>
                <li>Some servers refuse to answer from a home network, which leaves “unconfirmed”.</li>
                <li>Names not written in Latin letters are left for manual lookup, not guessed.</li>
                <li>For this assignment nothing is ever sent to a founder: test emails go only to you.</li>
              </ul>
            </div>
          </section>
        </>
      )}
    </main>
  )
}
