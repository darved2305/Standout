/**
 * Demo data for product previews and recorded product videos.
 * People and companies are fictional; portraits are Unsplash stock photos
 * (see public/media/CREDITS.md). Real data comes from the sourced pipeline.
 */
import type { EmailStatus } from '@/brand/colors'

export type Founder = {
  id: string
  name: string
  first: string
  photo: string
  role: string
  startup: string
  stage: string
  city: string
  sector: string
  whyNow: string
  ties: string[]
  email: EmailStatus
  score: number
}

const p = (n: string) => `/media/people/${n}.jpg`

export const user = { name: 'Aarav Kumar', first: 'Aarav', photo: p('aarav') }

export const founders: Founder[] = [
  { id: 'f1', name: 'Priya Raman', first: 'Priya', photo: p('priya'), role: 'Co-founder & CTO', startup: 'Lumen', stage: 'Seed', city: 'Bengaluru', sector: 'Fintech', whyNow: 'Raised a seed round 9 days ago', ties: ['NIT Trichy', 'ex-Razorpay'], email: 'verified', score: 94 },
  { id: 'f2', name: 'Arjun Mehta', first: 'Arjun', photo: p('arjun'), role: 'Founder & CEO', startup: 'Orbit', stage: 'Pre-seed', city: 'Remote', sector: 'Developer tools', whyNow: 'Posted a backend role yesterday', ties: ['GSoC alumni'], email: 'likely', score: 89 },
  { id: 'f3', name: 'Neha Kulkarni', first: 'Neha', photo: p('neha'), role: 'Co-founder', startup: 'Halo', stage: 'Series A', city: 'Pune', sector: 'Commerce', whyNow: 'Launched in 3 new cities this month', ties: ['Pune', 'ICPC'], email: 'risky', score: 81 },
  { id: 'f4', name: 'Kabir Sethi', first: 'Kabir', photo: p('kabir'), role: 'Founder', startup: 'Atlas', stage: 'Seed', city: 'Gurugram', sector: 'AI', whyNow: 'Shipped v2 of their API last week', ties: ['IIIT Hyderabad'], email: 'verified', score: 77 },
  { id: 'f5', name: 'Meera Iyer', first: 'Meera', photo: p('meera'), role: 'Co-founder & CPO', startup: 'Kite', stage: 'Seed', city: 'Mumbai', sector: 'Fintech', whyNow: 'Hiring post is 2 days old', ties: ['Tamil'], email: 'unknown', score: 72 },
]

export const byId = Object.fromEntries(founders.map((f) => [f.id, f])) as Record<string, Founder>

export const userFacts = [
  { type: 'Education', value: 'B.Tech ECE, NIT Trichy, 2025', quote: 'B.Tech, Electronics and Communication, NIT Tiruchirappalli (2021 to 2025)' },
  { type: 'Company', value: 'Backend intern, Razorpay', quote: 'Backend Engineering Intern, Razorpay, May to Jul 2024' },
  { type: 'Project', value: 'UPI reconciliation service (Go, Postgres)', quote: 'Built a reconciliation service in Go and Postgres for UPI settlement files' },
  { type: 'Skill', value: 'Go, Postgres, Kafka basics', quote: 'Go, PostgreSQL, Docker, basic Kafka' },
  { type: 'Community', value: 'GSoC 2024 contributor', quote: 'Google Summer of Code 2024, contributor' },
  { type: 'Hometown', value: 'Coimbatore, Tamil Nadu', quote: 'From your answers' },
]

export const draft = {
  to: 'Priya Raman',
  subject: 'NIT Trichy to backend at Lumen?',
  sentences: [
    { text: 'Hi Priya,', kind: 'plain' as const },
    {
      text: 'We both came through NIT Trichy, and we both spent time on payments at Razorpay.',
      kind: 'sourced' as const,
      mine: 'Your CV: "B.Tech, NIT Tiruchirappalli" and "Backend Engineering Intern, Razorpay"',
      theirs: 'Lumen, About page: "Priya studied at NIT Trichy and led payouts at Razorpay." Checked 6 Dec',
    },
    { text: "I'm Aarav, a backend engineer who graduated this year.", kind: 'plain' as const },
    {
      text: 'I built a UPI reconciliation service in Go and Postgres, close to what you are doing with merchant payouts.',
      kind: 'sourced' as const,
      mine: 'Your CV: "Built a reconciliation service in Go and Postgres for UPI settlement files"',
      theirs: 'Lumen, Careers page: "Backend engineer, payouts (Go, Postgres)". Checked 6 Dec',
    },
    { text: 'Are you hiring for the payouts backend role this quarter?', kind: 'ask' as const },
    { text: "If it isn't a fit, no worries. I won't follow up more than once.", kind: 'plain' as const },
  ],
}

export const pipeline = [
  { stage: 'Drafted', items: [{ id: 'f4', next: 'Review draft' }, { id: 'f5', next: 'Find a better address' }] },
  { stage: 'Sent', items: [{ id: 'f2', next: 'Follow up Thu 10 Dec' }] },
  { stage: 'Replied', items: [{ id: 'f1', next: 'Send 2 time slots by Tue' }] },
  { stage: 'Call', items: [{ id: 'f3', next: 'Call prep ready, Fri 4 pm' }] },
]

export const projectIdeas = [
  {
    title: 'Fix issue #142: retry logic in their Go SDK',
    hours: 4,
    kind: 'Open issue',
    why: '"Improve SDK reliability" is listed in their open backend role.',
    source: 'Orbit, Careers page. Checked 6 Dec',
    fit: 'Uses your Go skills',
  },
  {
    title: 'A Postman collection for their public API',
    hours: 3,
    kind: 'Integration',
    why: 'Their docs have no runnable examples yet.',
    source: 'Orbit, API docs. Checked 6 Dec',
    fit: 'Shows you read their docs',
  },
  {
    title: 'Three fixes for their sign-up flow',
    hours: 2,
    kind: 'Product teardown',
    why: 'Sign-up asks for a company domain before showing the product.',
    source: 'Orbit, website sign-up. Checked 6 Dec',
    fit: 'Good first conversation',
  },
]
