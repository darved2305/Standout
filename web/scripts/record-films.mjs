// Records the scripted product films (/film/:name) into real videos for the
// landing page: public/media/<name>.mp4 (H.264), .webm (VP9) and a poster.
// Uses Chrome's screencast at 2x for crisp text, then ffmpeg to encode.
// Run: pnpm dev, then pnpm films
import { chromium } from 'playwright-core'
import { execFileSync } from 'node:child_process'
import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'

const BASE = process.env.BASE_URL ?? 'http://localhost:5173'
const OUT = fileURLToPath(new URL('../public/media/', import.meta.url))
const TMP = fileURLToPath(new URL('../.film-frames/', import.meta.url))
const only = process.argv[2]
const films = ['tour', 'assistant', 'discover', 'sources', 'review', 'projects', 'replies']
  .filter((n) => !only || n === only)
  .map((name) => ({ name, width: 1400, height: 800 }))

mkdirSync(OUT, { recursive: true })
const browser = await chromium.launch({ channel: 'chrome', headless: true })
for (const f of films) {
  rmSync(TMP, { recursive: true, force: true })
  mkdirSync(TMP, { recursive: true })
  const ctx = await browser.newContext({ viewport: { width: f.width, height: f.height }, deviceScaleFactor: 2 })
  const page = await ctx.newPage()
  await page.goto(`${BASE}/film/${f.name}`, { waitUntil: 'networkidle' })
  await page.waitForFunction(() => window.__filmStarted)
  // Wait for the loop to come round to t=0 so the video starts at the beginning.
  const started = await page.evaluate(() => window.__filmStarted)
  const cycle = await page.evaluate(() => window.__filmDuration)
  const elapsed = Date.now() - started
  await page.waitForTimeout(cycle - (elapsed % cycle) - 60)

  const cdp = await ctx.newCDPSession(page)
  const frames = []
  cdp.on('Page.screencastFrame', async ({ data, metadata, sessionId }) => {
    frames.push({ data, ts: metadata.timestamp })
    await cdp.send('Page.screencastFrameAck', { sessionId }).catch(() => {})
  })
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 92, maxWidth: f.width * 2, maxHeight: f.height * 2, everyNthFrame: 1 })
  await page.waitForTimeout(cycle + 150)
  await cdp.send('Page.stopScreencast')
  await ctx.close()

  // Write frames + an ffconcat list with real per-frame durations.
  let list = 'ffconcat version 1.0\n'
  frames.forEach((fr, i) => {
    const file = join(TMP, `f${String(i).padStart(5, '0')}.jpg`)
    writeFileSync(file, Buffer.from(fr.data, 'base64'))
    const next = frames[i + 1]?.ts ?? fr.ts + 1 / 30
    list += `file '${file}'\nduration ${Math.max(0.001, next - fr.ts).toFixed(4)}\n`
  })
  list += `file '${join(TMP, `f${String(frames.length - 1).padStart(5, '0')}.jpg`)}'\n`
  writeFileSync(join(TMP, 'list.txt'), list)
  const vf = 'fps=30,scale=2100:-2:flags=lanczos'
  const listPath = join(TMP, 'list.txt')
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', listPath, '-vf', vf, '-c:v', 'libx264', '-preset', 'slow', '-crf', '21', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', '-an', join(OUT, `${f.name}.mp4`)])
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', listPath, '-vf', vf, '-c:v', 'libvpx-vp9', '-crf', '36', '-b:v', '0', '-row-mt', '1', '-an', join(OUT, `${f.name}.webm`)])
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', join(TMP, 'f00002.jpg'), '-vf', 'scale=2100:-2', '-q:v', '3', join(OUT, `${f.name}-poster.jpg`)])
  console.log(`${f.name}: ${frames.length} frames recorded`)
}
await browser.close()
rmSync(TMP, { recursive: true, force: true })
