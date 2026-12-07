import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion, useInView } from 'motion/react'
import { Check, ChevronDown, CircleAlert, Copy, ArrowUp, ShieldCheck, Sparkles } from 'lucide-react'
import { ButtonLink, ChevronLink } from '@/components/ui/Button'
import { BrandIcon, BrandTile, brands, type BrandKey } from '@/components/ui/BrandIcon'
import { StatusBadge } from '@/components/ui/Pill'
import { LogoGlyph, LogoMark } from '@/brand/Logo'
import { Avatar, BrowserFrame, Scaled } from '@/product/frame'
import { ComposerScreen, DiscoverScreen, FactsScreen } from '@/product/screens'
import { user } from '@/data/demo'
import { cn } from '@/lib/cn'
import { Container, Heading, Reveal, Stage } from './primitives'
import { ProductVideo } from './ProductVideo'

/* 1. Logo wall: the real services and models Standout runs on -------- */
const wall: BrandKey[] = ['yc', 'wikidata', 'github', 'greenhouse', 'huggingface', 'ollama', 'gemma', 'qwen', 'llama', 'supabase', 'postgres', 'gmail']

export function SourcesStrip() {
  return (
    <Container className="pt-24 sm:pt-28">
      <p className="text-center text-[14px] text-ink-muted">Built on open data and open models</p>
      <div className="mx-auto mt-9 grid max-w-[1100px] grid-cols-2 gap-x-6 gap-y-7 sm:grid-cols-3 lg:grid-cols-6">
        {wall.map((k) => (
          <div key={k} className="flex items-center justify-center gap-2 text-ink/40 transition-colors hover:text-ink/80">
            <BrandIcon name={k} mono className="size-[22px]" />
            <span className="display text-[19px] tracking-[-0.01em]">{brands[k].label}</span>
          </div>
        ))}
      </div>
    </Container>
  )
}

/* 2. How it works: auto-advancing steps over a real photo --------------- */
const steps = [
  { title: 'Add your background', body: 'Upload your CV and answer four questions. We show you every fact we read, and where it came from, before anything else happens.' },
  { title: 'See who fits and why', body: 'Founders ranked on why you want them, why they would want you, and why now. Every reason links to a fact.' },
  { title: 'Send something true', body: 'A short draft where every personal line has a source. You edit it and send it from your own Gmail.' },
]
const STEP_MS = 5200

export function HowItWorks() {
  const [active, setActive] = useState(0)
  const ref = useRef<HTMLDivElement>(null)
  const inView = useInView(ref, { amount: 0.2 })
  useEffect(() => {
    if (!inView) return
    const id = setTimeout(() => setActive((a) => (a + 1) % steps.length), STEP_MS)
    return () => clearTimeout(id)
  }, [active, inView])

  return (
    <Container id="how-it-works" className="pt-32 sm:pt-44">
      <div ref={ref} className="grid items-center gap-12 lg:grid-cols-2 lg:gap-16">
        <div>
          <Reveal>
            <h2 className="display text-[40px] sm:text-[52px] lg:text-[58px]">Finding a founder took a week of tabs. Now it's one list.</h2>
          </Reveal>
          <div className="mt-10 space-y-2">
            {steps.map((s, i) => (
              <button
                key={s.title}
                type="button"
                onClick={() => setActive(i)}
                className={cn('relative block w-full overflow-hidden rounded-2xl px-6 py-5 text-left transition-colors', i === active ? 'bg-canvas ring-1 ring-line-strong' : 'bg-surface hover:bg-surface-2')}
              >
                {i === active && (
                  <motion.span
                    key={`p-${active}`}
                    className="absolute left-1/2 top-0 h-[3px] -translate-x-1/2 rounded-b bg-ink-faint"
                    initial={{ width: 0 }}
                    animate={{ width: 64 }}
                    transition={{ duration: STEP_MS / 1000, ease: 'linear' }}
                  />
                )}
                <p className={cn('display text-[22px]', i === active ? 'text-ink' : 'text-ink-subtle')}>{s.title}</p>
                <AnimatePresence initial={false}>
                  {i === active && (
                    <motion.p initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden text-[15px] leading-relaxed text-ink-muted">
                      <span className="block pt-2">{s.body}</span>
                    </motion.p>
                  )}
                </AnimatePresence>
              </button>
            ))}
          </div>
          <p className="mt-8 max-w-md text-[14px] leading-relaxed text-ink-muted">
            <span className="font-semibold text-ink">One email, not fifty.</span> Small, specific batches get far more replies than blasts, so Standout keeps a daily limit.
          </p>
        </div>
        <Stage image="team" className="aspect-[4/3.4] w-full">
          <div className="absolute inset-x-5 bottom-5 sm:inset-x-8 sm:bottom-8">
            <AnimatePresence mode="wait">
              <motion.div
                key={active}
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
                className="overflow-hidden rounded-2xl bg-canvas shadow-float ring-1 ring-black/5"
              >
                <Scaled width={860}>
                  <div className="h-[470px] overflow-hidden">
                    {active === 0 && <FactsScreen />}
                    {active === 1 && <DiscoverScreen rows={4} />}
                    {active === 2 && <ComposerScreen openSource={3} review={false} />}
                  </div>
                </Scaled>
              </motion.div>
            </AnimatePresence>
          </div>
        </Stage>
      </div>
    </Container>
  )
}

/* 3. Assistant (one recorded video, like Cal.com's assistant section) -- */
export function Assistant() {
  return (
    <Container className="pt-32 sm:pt-44">
      <div className="grid gap-8 lg:grid-cols-2 lg:items-end">
        <Heading eyebrow="Assistant" title={<>One assistant, on every page.</>} />
        <Reveal delay={0.05}>
          <p className="text-[18px] leading-relaxed text-ink-muted sm:text-[20px]">
            Ask who to write to this week, why someone is ranked where they are, or to make a line less formal. It sees the page you have open and answers from your own facts.
          </p>
          <div className="mt-5 flex gap-2">
            <ChevronLink to="/signup" dark>
              Try it free
            </ChevronLink>
            <ChevronLink to="/#features">See every feature</ChevronLink>
          </div>
        </Reveal>
      </div>
      <p className="mt-10 text-[15px] text-ink-muted">Open it from any screen with ⌘K.</p>
      <Stage className="mt-5 px-3 pt-8 sm:px-12 sm:pt-14 lg:px-24">
        <BrowserFrame url="app.standout.in" className="rounded-b-none">
          <ProductVideo name="assistant" label="Asking the Standout assistant who to write to this week" />
        </BrowserFrame>
      </Stage>
    </Container>
  )
}

/* 4. Features: tabs, each with a real recording ---------------------- */
const featureTabs = [
  { id: 'discover', label: 'Discover', line: 'Founders ranked for you. Click any reason to see the fact behind it.' },
  { id: 'sources', label: 'Sources', line: 'Every personal line shows where it came from. Lines with no source get flagged before you send.' },
  { id: 'review', label: 'Draft review', line: 'Read your email the way the founder will, and see which line to cut.' },
  { id: 'projects', label: 'Projects', line: 'Three small things you could build for a startup, based on their own job posts and docs.' },
  { id: 'replies', label: 'Replies', line: 'Paste a reply. Get what they want, the next step and a due date.' },
] as const

const more = [
  { title: 'Tailored CV', body: 'A one-page CV for each startup, reordered for them. Nothing is added that is not on your CV.' },
  { title: 'Email check', body: 'Every founder address shows how it was found and checked. Unknown addresses are blocked.' },
  { title: 'Send limits', body: 'A founder only hears from a few students a month. Past that, the write button turns off for everyone else.' },
  { title: 'Call prep', body: 'A one-page brief before the call, and a practice run with likely questions.' },
  { title: 'Follow-ups', body: 'One follow-up, only if it adds something new. It stops the moment they reply.' },
  { title: 'Your data', body: 'Export or delete everything from Settings, any time. Gmail access is send-only.' },
]

export function Features() {
  const [tab, setTab] = useState<(typeof featureTabs)[number]['id']>('discover')
  const current = featureTabs.find((t) => t.id === tab) ?? featureTabs[0]
  return (
    <Container id="features" className="pt-32 sm:pt-44">
      <Heading title={<>Everything between the first email and the call.</>} />
      <div className="no-scrollbar mt-10 flex max-w-full overflow-x-auto">
        <div className="inline-flex rounded-xl bg-surface p-1" role="tablist" aria-label="Features">
          {featureTabs.map((t) => (
            <button
              key={t.id}
              role="tab"
              aria-selected={tab === t.id}
              onClick={() => setTab(t.id)}
              className={cn('h-9 whitespace-nowrap rounded-lg px-3.5 text-[14px] font-medium transition-all', tab === t.id ? 'bg-canvas shadow-soft ring-1 ring-black/5' : 'text-ink-muted hover:text-ink')}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>
      <p className="mt-4 min-h-[24px] text-[15px] text-ink-muted">{current.line}</p>
      <Stage image="colleagues" className="mt-5 px-3 pt-8 sm:px-12 sm:pt-14 lg:px-24">
        <BrowserFrame url={`app.standout.in/${tab}`} className="rounded-b-none">
          <AnimatePresence mode="wait">
            <motion.div key={tab} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.25 }}>
              <ProductVideo name={tab} label={`${current.label} in Standout`} />
            </motion.div>
          </AnimatePresence>
        </BrowserFrame>
      </Stage>
      <div className="mt-14 grid gap-x-10 gap-y-9 border-t border-line-strong pt-12 sm:grid-cols-2 lg:grid-cols-3">
        {more.map((m) => (
          <Reveal key={m.title}>
            <p className="text-[16px] font-semibold">{m.title}</p>
            <p className="mt-1.5 text-[15px] leading-relaxed text-ink-muted">{m.body}</p>
          </Reveal>
        ))}
      </div>
    </Container>
  )
}

/* 5. Integration hub with real logos ------------------------------------ */
const hubLeft: BrandKey[] = ['yc', 'wikidata', 'github', 'greenhouse', 'huggingface']
const hubRight: BrandKey[] = ['gmail', 'ollama', 'gemma', 'qwen', 'llama', 'supabase']
const integrations: { key: BrandKey; name: string; desc: string }[] = [
  { key: 'gmail', name: 'Gmail', desc: 'Sends from your own mailbox, send-only. We never read your inbox.' },
  { key: 'ollama', name: 'Ollama', desc: 'Runs open models on your laptop. No API key, no cost.' },
  { key: 'gemma', name: 'Gemma', desc: "Google's open model reads CVs and drafts emails." },
  { key: 'qwen', name: 'Qwen', desc: 'A second open model, used to compare drafts.' },
  { key: 'llama', name: 'Llama', desc: "Meta's open model, available as a fallback." },
  { key: 'huggingface', name: 'Hugging Face', desc: 'Small open models for search and fact checking.' },
  { key: 'yc', name: 'YC directory', desc: 'Finds active India-linked startups and who is hiring.' },
  { key: 'wikidata', name: 'Wikidata', desc: 'Founders and founding dates under an open licence.' },
  { key: 'github', name: 'GitHub', desc: 'Open issues that become project ideas.' },
  { key: 'greenhouse', name: 'Greenhouse', desc: 'Open roles from public job boards.' },
  { key: 'supabase', name: 'Supabase', desc: 'Sign-in and storage, private by default.' },
  { key: 'postgres', name: 'Postgres', desc: 'One database for data, search and background jobs.' },
]

function HubLines({ left, right }: { left: number; right: number }) {
  const W = 1000
  const H = 600
  const cx = W / 2
  const cy = H / 2
  const ys = (n: number) => Array.from({ length: n }, (_, i) => (H / n) * (i + 0.5))
  return (
    <svg className="absolute inset-0 size-full" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden>
      <g fill="none" stroke="#d4d4d4" strokeWidth="1.4">
        {ys(left).map((y, i) => (
          <path key={`l${i}`} d={`M 80 ${y} C 300 ${y}, 300 ${cy + (y - cy) * 0.12}, ${cx - 60} ${cy + (y - cy) * 0.12}`} vectorEffect="non-scaling-stroke" />
        ))}
        {ys(right).map((y, i) => (
          <path key={`r${i}`} d={`M ${W - 80} ${y} C ${W - 300} ${y}, ${W - 300} ${cy + (y - cy) * 0.12}, ${cx + 60} ${cy + (y - cy) * 0.12}`} vectorEffect="non-scaling-stroke" />
        ))}
      </g>
    </svg>
  )
}

export function SourcesHub() {
  return (
    <Container id="data" className="pt-32 sm:pt-44">
      <Heading eyebrow="Data" title={<>Every fact sourced, every model open.</>} lead="If a site's terms say no, we don't use it. That rules out LinkedIn and Crunchbase." />
      <Reveal className="mt-12 rounded-[24px] bg-surface p-5 sm:p-10">
        <div className="relative mx-auto h-[300px] max-w-[760px] sm:h-[380px]">
          <HubLines left={hubLeft.length} right={hubRight.length} />
          <div className="absolute inset-y-0 left-0 flex flex-col justify-around">
            {hubLeft.map((k) => (
              <BrandTile key={k} name={k} size="md" className="sm:size-[52px]" />
            ))}
          </div>
          <div className="absolute inset-y-0 right-0 flex flex-col justify-around">
            {hubRight.map((k) => (
              <BrandTile key={k} name={k} size="md" className="sm:size-[52px]" />
            ))}
          </div>
          <span className="absolute left-1/2 top-1/2 grid size-[84px] -translate-x-1/2 -translate-y-1/2 place-items-center rounded-[22px] bg-ink text-white shadow-float sm:size-[104px] sm:rounded-[26px]">
            <LogoGlyph className="size-12 sm:size-14" />
          </span>
        </div>
        <div className="mt-10 grid gap-x-10 gap-y-8 border-t border-line-strong pt-10 sm:grid-cols-2 lg:grid-cols-3">
          {integrations.map(({ key, name, desc }) => (
            <div key={name} className="flex gap-3.5">
              <BrandTile name={key} size="sm" />
              <div>
                <p className="text-[15px] font-semibold">{name}</p>
                <p className="mt-0.5 text-[14px] leading-relaxed text-ink-muted">{desc}</p>
              </div>
            </div>
          ))}
        </div>
      </Reveal>
    </Container>
  )
}

/* 6. Public profile for hiring agents ---------------------------------- */
const agentTabs = ['llms.txt', 'JSON'] as const
const agentCode: Record<(typeof agentTabs)[number], string> = {
  'llms.txt': '# Aarav Kumar, backend engineer\n> Claims marked [checked] were verified by Standout.\n- [checked] UPI reconciliation service in Go: github.com/aarav/recon\n- [checked] Google Summer of Code 2024\n- [self-reported] Kafka basics',
  JSON: '{\n  "@type": "Person",\n  "name": "Aarav Kumar",\n  "claims": [\n    { "text": "UPI reconciliation in Go", "status": "checked" },\n    { "text": "Kafka basics", "status": "self_reported" }\n  ]\n}',
}

export function Agents() {
  const [tab, setTab] = useState<(typeof agentTabs)[number]>('llms.txt')
  const [typed, setTyped] = useState('')
  const stageRef = useRef<HTMLDivElement>(null)
  const stageInView = useInView(stageRef, { once: true, amount: 0.3 })
  const query = 'Find a backend intern who shipped Go in production'
  useEffect(() => {
    if (!stageInView) return
    let i = 0
    const id = setInterval(() => {
      i++
      setTyped(query.slice(0, i))
      if (i >= query.length) clearInterval(id)
    }, 45)
    return () => clearInterval(id)
  }, [stageInView])

  return (
    <Container id="agents" className="pt-32 sm:pt-44">
      <div className="grid gap-12 lg:grid-cols-2 lg:items-center">
        <div>
          <Heading title={<>A profile hiring agents can trust.</>} lead="More startups now screen with AI. Your public profile has a page for people and a version for software, and it marks which claims we actually checked." />
          <div className="mt-8 max-w-[460px] rounded-2xl bg-canvas p-2 ring-1 ring-line-strong">
            <div className="flex items-center justify-between px-1">
              <div className="flex gap-1">
                {agentTabs.map((t) => (
                  <button key={t} onClick={() => setTab(t)} className={cn('h-7 rounded-md px-2.5 text-[12.5px] font-medium', tab === t ? 'bg-surface' : 'text-ink-muted')}>
                    {t}
                  </button>
                ))}
              </div>
              <button className="grid size-7 place-items-center rounded-md text-ink-subtle hover:bg-surface" aria-label="Copy" onClick={() => navigator.clipboard?.writeText(agentCode[tab])}>
                <Copy className="size-3.5" />
              </button>
            </div>
            <pre className="mt-1 overflow-x-auto whitespace-pre-wrap rounded-xl bg-surface p-3.5 font-mono text-[12px] leading-relaxed text-ink">{agentCode[tab]}</pre>
          </div>
          <div className="mt-5 flex gap-2">
            <ChevronLink to="/signup" dark>
              Create your profile
            </ChevronLink>
            <ChevronLink to="/#faq">How checking works</ChevronLink>
          </div>
        </div>
        <Stage className="p-5 sm:p-8">
          <div ref={stageRef} className="mb-4 flex justify-center gap-1.5">
            {(['ollama', 'gemma', null, 'qwen', 'llama', 'huggingface'] as const).map((k, i) =>
              k ? (
                <BrandTile key={k} name={k} size="sm" className="size-9" />
              ) : (
                <span key={i} className="grid size-9 place-items-center rounded-lg bg-ink text-white">
                  <LogoGlyph className="size-5" />
                </span>
              ),
            )}
          </div>
          <div className="rounded-2xl bg-canvas p-4 shadow-card ring-1 ring-black/5">
            <div className="flex items-center justify-between text-[12px] text-ink-subtle">
              <span className="flex items-center gap-1.5 font-medium text-ink">
                <Sparkles className="size-3.5" /> Hiring agent
              </span>
              Standout connected
            </div>
            <div className="mt-4 flex justify-end">
              <span className="max-w-[80%] rounded-2xl bg-surface px-3.5 py-2 text-[13.5px]">
                {typed}
                <span className="ml-px inline-block h-3.5 w-px translate-y-0.5 animate-pulse bg-ink" />
              </span>
            </div>
            <AnimatePresence>
              {typed.length === query.length && (
                <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="mt-4 rounded-xl border border-line-strong p-3.5">
                  <div className="flex items-center gap-2.5">
                    <Avatar src={user.photo} name={user.name} className="size-9 ring-0" />
                    <div>
                      <p className="text-[14px] font-semibold">{user.name}</p>
                      <p className="text-[12px] text-ink-subtle">standout.in/aarav</p>
                    </div>
                  </div>
                  <ul className="mt-3 space-y-1.5 text-[12.5px]">
                    <li className="flex items-center gap-2">
                      <ShieldCheck className="size-3.5 text-verified" /> UPI reconciliation in Go <span className="text-ink-subtle">checked</span>
                    </li>
                    <li className="flex items-center gap-2">
                      <ShieldCheck className="size-3.5 text-verified" /> Google Summer of Code 2024 <span className="text-ink-subtle">checked</span>
                    </li>
                    <li className="flex items-center gap-2 text-ink-muted">
                      <CircleAlert className="size-3.5" /> Kafka basics <span className="text-ink-subtle">self-reported</span>
                    </li>
                  </ul>
                </motion.div>
              )}
            </AnimatePresence>
            <div className="mt-4 flex h-10 items-center rounded-full border border-line-strong pl-4 pr-1 text-[13px] text-ink-subtle">
              <span className="flex-1">Ask anything</span>
              <span className="grid size-8 place-items-center rounded-full bg-ink text-white">
                <ArrowUp className="size-4" />
              </span>
            </div>
          </div>
        </Stage>
      </div>
    </Container>
  )
}

/* 7. For founders --------------------------------------------------------- */
export function Founders() {
  return (
    <Container id="founders" className="pt-32 sm:pt-44">
      <Heading eyebrow="For founders" title={<>Founders get a say too.</>} lead="Tell us what you want to hear about, set a limit, or opt out in one step. No account needed." />
      <div className="mt-6 flex gap-2">
        <ChevronLink to="/opt-out" dark>
          Opt out as a founder
        </ChevronLink>
        <ChevronLink to="/opt-out#limits">How limits work</ChevronLink>
      </div>
      <Reveal className="mt-10 grid overflow-hidden rounded-[24px] ring-1 ring-line-strong lg:grid-cols-2">
        <div className="bg-canvas p-8 sm:p-12">
          <span className="flex items-center gap-2">
            <LogoMark className="size-6" />
            <span className="display text-[19px] tracking-[-0.03em]">standout</span>
            <span className="rounded-md bg-surface px-1.5 py-0.5 text-[11px] font-medium text-ink-muted">Founders</span>
          </span>
          <p className="display mt-14 text-[30px] leading-[1.25] text-ink-faint sm:text-[36px]">
            I'm hiring <span className="text-ink underline decoration-ink-faint decoration-dotted underline-offset-[6px]">a backend engineer</span> in{' '}
            <span className="text-ink underline decoration-ink-faint decoration-dotted underline-offset-[6px]">Bengaluru</span>. Send me{' '}
            <span className="text-ink underline decoration-ink-faint decoration-dotted underline-offset-[6px]">work, not CVs</span>, at most{' '}
            <span className="text-ink underline decoration-ink-faint decoration-dotted underline-offset-[6px]">3 a month</span>.
          </p>
          <span className="mt-8 inline-flex h-8 items-center gap-2 rounded-lg bg-surface px-3 text-[13px] font-medium text-ink-muted">Save preferences</span>
        </div>
        <div className="relative grid min-h-[380px] place-items-center p-8">
          <img src="/media/bg/desk.jpg" alt="" aria-hidden loading="lazy" decoding="async" className="absolute inset-0 size-full object-cover" />
          <div className="relative w-full max-w-[340px] space-y-3">
            {[
              ['First emails to you, all users', '2 of 5 this month'],
              ['Follow-ups allowed', 'One, with something new'],
              ['Tracking pixels', 'Never'],
              ['"No" in a reply', 'Stops everyone, for good'],
            ].map(([k, v]) => (
              <div key={k} className="flex items-center justify-between rounded-xl bg-canvas/95 px-4 py-3 text-[13.5px] shadow-card">
                <span className="text-ink-muted">{k}</span>
                <span className="font-semibold">{v}</span>
              </div>
            ))}
          </div>
        </div>
      </Reveal>
    </Container>
  )
}

/* 8. Cost per 1,000 founders ------------------------------------------- */
export function Numbers() {
  const rows = [
    ['Done ourselves', 'Email patterns, mail-server checks, open-source verifier', '$0'],
    ['Hybrid (what we use)', 'Ourselves first, a paid finder only for the rest', '~$6'],
    ['Paid tools only', 'A commercial finder and verifier', '$14 to $36'],
  ]
  return (
    <Container className="pt-32 sm:pt-44">
      <div className="grid gap-12 lg:grid-cols-[1fr_1.1fr] lg:items-center">
        <Heading eyebrow="Costs" title={<>What finding a founder's email costs.</>} lead="Per 1,000 founders, from current vendor prices. We publish the real numbers from our own sample as we measure them." />
        <Reveal className="overflow-hidden rounded-[22px] ring-1 ring-line-strong">
          {rows.map(([name, how, cost], i) => (
            <div key={name} className={cn('flex items-center gap-4 px-6 py-5', i > 0 && 'border-t border-line-strong', i === 1 && 'bg-surface')}>
              <div className="flex-1">
                <p className="text-[15px] font-semibold">{name}</p>
                <p className="mt-0.5 text-[13.5px] text-ink-muted">{how}</p>
              </div>
              <p className="display text-[28px]">{cost}</p>
            </div>
          ))}
          <div className="flex flex-wrap gap-2 border-t border-line-strong px-6 py-4">
            {(['verified', 'likely', 'risky', 'unknown', 'invalid'] as const).map((s) => (
              <StatusBadge key={s} status={s} />
            ))}
          </div>
        </Reveal>
      </div>
    </Container>
  )
}

/* 9. FAQ ------------------------------------------------------------------ */
const faqs = [
  ['What is Standout and how does it work?', 'You add your CV and a few answers. We rank founders of Indian startups by why you want them, why they would want you and why now. Then we draft a short email where every personal line has a source. You review it and send it from your own Gmail.'],
  ['Does it send emails without me?', 'Never. Every email needs your click.'],
  ['How do you keep emails true?', 'The AI only writes from facts you confirmed and facts we found about the founder. Any name, number or claim we cannot trace to a source gets flagged before you can send.'],
  ['Where does the founder data come from?', 'Public sources that allow it: the YC directory, Wikidata, company websites, public job boards and government company records. No LinkedIn and no Crunchbase.'],
  ['How much does it cost?', 'Free for students. It runs on open models.'],
  ['I am a founder. How do I stop emails?', 'Use the founder opt-out page. Your address goes on a list every write and send is checked against, right away.'],
]

export function Faq() {
  const [open, setOpen] = useState<number | null>(0)
  return (
    <Container id="faq" className="pt-32 sm:pt-44">
      <div className="grid gap-10 lg:grid-cols-[1fr_1.3fr]">
        <div>
          <Heading title={<>Frequently asked questions.</>} lead="The short ones are here. For anything else, press ⌘K and ask." />
          <div className="mt-6 flex gap-2">
            <ChevronLink to="/signup" dark>
              Get started
            </ChevronLink>
            <ChevronLink to="/login">Sign in</ChevronLink>
          </div>
        </div>
        <div className="space-y-2.5">
          {faqs.map(([q, a], i) => (
            <div key={q} className="overflow-hidden rounded-2xl bg-surface">
              <button onClick={() => setOpen(open === i ? null : i)} aria-expanded={open === i} className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left text-[16px] font-semibold sm:text-[17px]">
                {q}
                <span className="grid size-7 shrink-0 place-items-center rounded-full bg-canvas shadow-soft">
                  <ChevronDown className={cn('size-4 transition-transform', open === i && 'rotate-180')} />
                </span>
              </button>
              <AnimatePresence initial={false}>
                {open === i && (
                  <motion.div initial={{ height: 0 }} animate={{ height: 'auto' }} exit={{ height: 0 }} className="overflow-hidden">
                    <p className="px-5 pb-5 text-[15px] leading-relaxed text-ink-muted">{a}</p>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          ))}
        </div>
      </div>
    </Container>
  )
}

/* 10. Final CTA ------------------------------------------------------------- */
export function FinalCta() {
  return (
    <Container className="pb-32 pt-36 sm:pb-40 sm:pt-48">
      <Reveal className="text-center">
        <h2 className="display mx-auto max-w-[760px] text-[46px] sm:text-[64px] lg:text-[72px]">Cold email for absolutely everyone.</h2>
        <p className="mx-auto mt-6 max-w-[520px] text-[17px] leading-relaxed text-ink-muted">Free for students. Add your CV, see who fits, and send something true.</p>
        <ButtonLink to="/signup" size="xl" className="mt-9">
          Get started for free
        </ButtonLink>
        <p className="mt-4 text-[13px] text-ink-muted">
          or{' '}
          <a href="#how-it-works" className="underline decoration-ink-faint underline-offset-4">
            see how it works
          </a>
        </p>
        <div className="mt-10 flex flex-wrap items-center justify-center gap-6 text-[13px] text-ink-muted">
          <span className="flex items-center gap-1.5">
            <Check className="size-4 text-verified" /> A source for every line
          </span>
          <span className="flex items-center gap-1.5">
            <Check className="size-4 text-verified" /> Public data only
          </span>
          <span className="flex items-center gap-1.5">
            <Check className="size-4 text-verified" /> You always hit send
          </span>
        </div>
      </Reveal>
    </Container>
  )
}
