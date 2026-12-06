// Captures the UI screens into design/screens/ using the locally installed
// Google Chrome (no browser download). Run: pnpm dev, then pnpm screenshots
import { chromium } from 'playwright-core'
import { mkdir } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'

const BASE = process.env.BASE_URL ?? 'http://localhost:5173'
const OUT = fileURLToPath(new URL('../design/screens/', import.meta.url))
const only = process.argv[2]

const shots = [
  { name: 'landing-desktop-full', path: '/', vp: [1440, 900], full: true },
  { name: 'landing-desktop-hero', path: '/', vp: [1440, 900] },
  { name: 'landing-section', path: '/', vp: [1440, 900], sections: true },
  { name: 'landing-mobile-full', path: '/', vp: [390, 844], full: true, mobile: true },
  { name: 'landing-mobile-hero', path: '/', vp: [390, 844], mobile: true },
  { name: 'login-desktop', path: '/login', vp: [1440, 900] },
  { name: 'login-mobile', path: '/login', vp: [390, 844], mobile: true },
  { name: 'signup-desktop', path: '/signup', vp: [1440, 900] },
  { name: 'signup-mobile', path: '/signup', vp: [390, 844], mobile: true },
  { name: 'forgot-password-desktop', path: '/forgot-password', vp: [1440, 900] },
  { name: 'app-home', path: '/preview/app/home', vp: [1440, 900] },
  { name: 'app-onboarding', path: '/preview/app/onboarding', vp: [1440, 900] },
  { name: 'app-discover', path: '/preview/app/discover', vp: [1440, 900] },
  { name: 'app-composer-receipts', path: '/preview/app/composer', vp: [1440, 900] },
  { name: 'app-pipeline', path: '/preview/app/pipeline', vp: [1440, 900] },
  { name: 'chat-widget-open', path: '/', vp: [1440, 900], chat: true },
  { name: 'chat-widget-answer', path: '/', vp: [1440, 900], chat: true, ask: 'Where does the founder data come from?' },
]

await mkdir(OUT, { recursive: true })
const browser = await chromium.launch({ channel: 'chrome', headless: true })
for (const s of shots) {
  if (only && !s.name.includes(only)) continue
  const ctx = await browser.newContext({
    viewport: { width: s.vp[0], height: s.vp[1] },
    deviceScaleFactor: 2,
    isMobile: !!s.mobile,
    hasTouch: !!s.mobile,
    reducedMotion: 'no-preference',
  })
  const page = await ctx.newPage()
  await page.goto(BASE + s.path, { waitUntil: 'networkidle' })
  await page.evaluate(() => document.fonts.ready)
  if (s.full) {
    // Scroll through so every on-scroll reveal has played, then return to top.
    await page.evaluate(async () => {
      for (let y = 0; y < document.body.scrollHeight; y += 350) {
        window.scrollTo(0, y)
        await new Promise((r) => setTimeout(r, 220))
      }
      window.scrollTo(0, 0)
    })
  }
  if (s.sections) {
    const count = await page.evaluate(() => document.querySelectorAll('main > section').length)
    for (let i = 0; i < count; i++) {
      await page.evaluate((idx) => {
        const el = document.querySelectorAll('main > section')[idx]
        window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - 90)
      }, i)
      await page.waitForTimeout(1400)
      await page.screenshot({ path: `${OUT}landing-section-${String(i + 1).padStart(2, '0')}.png` })
    }
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight))
    await page.waitForTimeout(1200)
    await page.screenshot({ path: `${OUT}landing-section-${String(count + 1).padStart(2, '0')}-footer.png` })
    console.log('saved', count + 1, 'section shots')
    await ctx.close()
    continue
  }
  if (s.chat) {
    await page.keyboard.press('Meta+k')
    await page.waitForTimeout(400)
    if (s.ask) {
      await page.keyboard.type(s.ask)
      await page.keyboard.press('Enter')
      await page.waitForTimeout(2600)
    }
  }
  await page.waitForTimeout(s.name.includes('hero') ? 2600 : 900)
  await page.screenshot({ path: `${OUT}${s.name}.png`, fullPage: !!s.full })
  console.log('saved', s.name)
  await ctx.close()
}
await browser.close()
