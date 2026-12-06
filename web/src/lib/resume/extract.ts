import { safeText } from '@shared/resume/text.ts'

/**
 * Reads a resume file in the browser. Nothing here leaves the device; the
 * caller uploads the original file and sends the extracted text to the parser.
 *
 * Supported: PDF (text or scanned), Word .docx, PNG/JPEG/WebP photos, plain text.
 * The file's real type is read from its first bytes, not its name.
 */

export const MAX_BYTES = 10 * 1024 * 1024
const MAX_PAGES = 50
const TEXT_PAGES = 12
const IMAGE_PAGES = 4

export type ResumeMime = 'application/pdf' | 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' | 'image/png' | 'image/jpeg' | 'image/webp' | 'text/plain'

export type ExtractedResume = {
  mime: ResumeMime
  fileName: string
  byteSize: number
  sha256: string
  pageCount: number
  text: string
  links: string[]
  images: string[]
  scanned: boolean
  bytes: Uint8Array<ArrayBuffer>
}

export type ExtractErrorCode = 'empty' | 'too_large' | 'unsupported' | 'old_word' | 'encrypted' | 'damaged' | 'too_many_pages' | 'no_text'
export class ExtractError extends Error {
  readonly code: ExtractErrorCode
  constructor(code: ExtractErrorCode, message: string) {
    super(message)
    this.code = code
  }
}

export async function sha256Hex(bytes: Uint8Array<ArrayBuffer>): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', bytes)
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

function sniff(bytes: Uint8Array): ResumeMime | 'doc' | null {
  const ascii = (start: number, text: string) => [...text].every((char, i) => bytes[start + i] === char.charCodeAt(0))
  if (ascii(0, '%PDF-') || (bytes.length > 1024 && new TextDecoder('latin1').decode(bytes.subarray(0, 1024)).includes('%PDF-'))) return 'application/pdf'
  if (bytes[0] === 0x89 && ascii(1, 'PNG')) return 'image/png'
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg'
  if (ascii(0, 'RIFF') && ascii(8, 'WEBP')) return 'image/webp'
  if (bytes[0] === 0xd0 && bytes[1] === 0xcf && bytes[2] === 0x11 && bytes[3] === 0xe0) return 'doc'
  if (ascii(0, 'PK\u0003\u0004')) {
    const head = new TextDecoder('latin1').decode(bytes.subarray(0, Math.min(bytes.length, 4000)))
    return head.includes('word/') || head.includes('[Content_Types].xml') ? 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' : null
  }
  // Plain text: valid UTF-8 (or UTF-16 with a byte order mark) that is mostly printable.
  try {
    const text = bytes[0] === 0xff && bytes[1] === 0xfe ? new TextDecoder('utf-16le', { fatal: true }).decode(bytes)
      : new TextDecoder('utf-8', { fatal: true }).decode(bytes.subarray(0, Math.min(bytes.length, 65536)))
    const sample = text.slice(0, 20000)
    let control = 0
    for (let i = 0; i < sample.length; i++) { const code = sample.charCodeAt(i); if (code < 9 || (code > 13 && code < 32)) control++ }
    if (sample.trim() && control / sample.length < 0.01) return 'text/plain'
  } catch { /* not text */ }
  return null
}

/* PDF ------------------------------------------------------------------- */

type Item = { s: string; x: number; y: number; w: number; h: number }

function joinLine(items: Item[]): string {
  items.sort((a, b) => a.x - b.x)
  let out = ''
  let end = -Infinity
  for (const item of items) {
    const gap = item.x - end
    if (out && gap > Math.max(1, item.h * 0.18) && !out.endsWith(' ') && !item.s.startsWith(' ')) out += ' '
    out += item.s
    end = Math.max(end, item.x + item.w)
  }
  return out.replace(/\s+/g, ' ').trim()
}

function toLines(items: Item[]): { y: number; text: string }[] {
  const sorted = [...items].sort((a, b) => b.y - a.y || a.x - b.x)
  const lines: { y: number; h: number; items: Item[] }[] = []
  for (const item of sorted) {
    const line = lines[lines.length - 1]
    if (line && Math.abs(line.y - item.y) <= Math.max(2, Math.min(line.h, item.h) * 0.5)) line.items.push(item)
    else lines.push({ y: item.y, h: item.h, items: [item] })
  }
  return lines.map((line) => ({ y: line.y, text: joinLine(line.items) })).filter((line) => line.text)
}

/**
 * Reading order for one page. Two-column layouts are detected by an empty
 * vertical band in the middle of the page whose two sides do not share rows.
 * A one-column resume with right-aligned dates shares rows, so it stays as is.
 */
export function orderPage(items: Item[], width: number): string[] {
  if (items.length < 12) return toLines(items).map((line) => line.text)
  const bins = 160
  const cover = new Array<number>(bins).fill(0)
  for (const item of items) {
    const from = Math.max(0, Math.floor((item.x / width) * bins))
    const to = Math.min(bins - 1, Math.ceil(((item.x + item.w) / width) * bins))
    for (let i = from; i <= to; i++) cover[i]++
  }
  const quiet = Math.max(1, Math.floor(items.length * 0.04))
  let best: [number, number] | null = null
  for (let i = Math.floor(bins * 0.18); i < Math.ceil(bins * 0.82); i++) {
    if (cover[i] > quiet) continue
    let j = i
    while (j + 1 < bins * 0.82 && cover[j + 1] <= quiet) j++
    if (!best || j - i > best[1] - best[0]) best = [i, j]
    i = j
  }
  if (best && best[1] - best[0] + 1 >= bins * 0.015) {
    const gutterStart = (best[0] / bins) * width
    const gutterEnd = ((best[1] + 1) / bins) * width
    const left = items.filter((item) => item.x + item.w <= gutterEnd && item.x < gutterStart)
    const right = items.filter((item) => item.x >= gutterStart && !left.includes(item))
    const spanning = items.filter((item) => !left.includes(item) && !right.includes(item))
    if (left.length >= items.length * 0.15 && right.length >= items.length * 0.15) {
      const leftLines = toLines(left)
      const rightLines = toLines(right)
      const shared = rightLines.filter((line) => leftLines.some((other) => Math.abs(other.y - line.y) < 2)).length
      if (leftLines.length >= 4 && rightLines.length >= 4 && shared / rightLines.length < 0.5) {
        const top = Math.max(...[...left, ...right].map((item) => item.y))
        const header = toLines(spanning.filter((item) => item.y >= top - 1))
        const rest = toLines(spanning.filter((item) => item.y < top - 1))
        return [...header, ...leftLines, ...rightLines, ...rest].map((line) => line.text)
      }
    }
  }
  return toLines(items).map((line) => line.text)
}

async function readPdf(bytes: Uint8Array<ArrayBuffer>) {
  const pdfjs = await import('pdfjs-dist')
  const { default: workerSrc } = await import('pdfjs-dist/build/pdf.worker.min.mjs?url')
  pdfjs.GlobalWorkerOptions.workerSrc = workerSrc
  const task = pdfjs.getDocument({ data: bytes.slice(), stopAtErrors: false })
  let document
  try {
    document = await task.promise
  } catch (failure) {
    const name = (failure as { name?: string }).name
    if (name === 'PasswordException') throw new ExtractError('encrypted', 'This PDF is password protected. Remove the password, or save a copy without one.')
    throw new ExtractError('damaged', 'This PDF looks damaged. Try exporting it again.')
  }
  try {
    if (document.numPages > MAX_PAGES) throw new ExtractError('too_many_pages', `This PDF has ${document.numPages} pages. Upload a resume of ${MAX_PAGES} pages or fewer.`)
    const pages: string[] = []
    const links = new Set<string>()
    for (let n = 1; n <= Math.min(document.numPages, TEXT_PAGES); n++) {
      const page = await document.getPage(n)
      const viewport = page.getViewport({ scale: 1 })
      const content = await page.getTextContent()
      const items: Item[] = []
      for (const raw of content.items) {
        if (!('str' in raw) || !raw.str || !raw.str.trim()) continue
        const [a, b, , d, x, y] = raw.transform as number[]
        const h = Math.hypot(b, d) || raw.height || 10
        items.push({ s: raw.str, x, y, w: raw.width || raw.str.length * h * 0.5, h: Math.abs(h) || Math.abs(a) })
      }
      pages.push(orderPage(items, viewport.width).join('\n'))
      for (const annotation of await page.getAnnotations()) {
        if (annotation.subtype === 'Link' && typeof annotation.url === 'string') links.add(annotation.url)
      }
      page.cleanup()
    }
    const text = pages.join('\n\n')
    const meaningful = (text.match(/[\p{L}\p{N}]/gu) ?? []).length
    const scanned = meaningful < 60 * Math.min(document.numPages, TEXT_PAGES)
    const images: string[] = []
    if (scanned) {
      for (let n = 1; n <= Math.min(document.numPages, IMAGE_PAGES); n++) {
        const page = await document.getPage(n)
        const base = page.getViewport({ scale: 1 })
        const viewport = page.getViewport({ scale: Math.min(2.5, 1700 / base.width) })
        const canvas = window.document.createElement('canvas')
        canvas.width = Math.ceil(viewport.width)
        canvas.height = Math.ceil(viewport.height)
        const context = canvas.getContext('2d')!
        context.fillStyle = '#fff'
        context.fillRect(0, 0, canvas.width, canvas.height)
        await page.render({ canvas, canvasContext: context, viewport }).promise
        if (!isBlank(canvas)) images.push(toJpeg(canvas))
        page.cleanup()
      }
    }
    return { text, links: [...links], pageCount: document.numPages, images, scanned }
  } finally {
    void task.destroy()
  }
}

/* Images ------------------------------------------------------------------ */

/** A page with almost no dark pixels has nothing to read; don't send it to the model. */
function isBlank(canvas: HTMLCanvasElement): boolean {
  const sample = document.createElement('canvas')
  sample.width = 200
  sample.height = Math.max(1, Math.round((canvas.height / canvas.width) * 200))
  const context = sample.getContext('2d', { willReadFrequently: true })!
  context.drawImage(canvas, 0, 0, sample.width, sample.height)
  const { data } = context.getImageData(0, 0, sample.width, sample.height)
  let dark = 0
  for (let i = 0; i < data.length; i += 4) if (data[i] + data[i + 1] + data[i + 2] < 600) dark++
  return dark / (data.length / 4) < 0.002
}

function toJpeg(canvas: HTMLCanvasElement): string {
  for (const quality of [0.85, 0.72, 0.6, 0.5]) {
    const url = canvas.toDataURL('image/jpeg', quality)
    if (url.length <= 2_600_000) return url
  }
  return canvas.toDataURL('image/jpeg', 0.4)
}

async function readImage(bytes: Uint8Array<ArrayBuffer>, mime: string) {
  let bitmap: ImageBitmap
  try {
    bitmap = await createImageBitmap(new Blob([bytes], { type: mime }), { imageOrientation: 'from-image' })
  } catch {
    throw new ExtractError('damaged', 'We couldn’t open this image. Try a PNG or JPEG.')
  }
  const scale = Math.min(1, 2000 / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(32, Math.round(bitmap.width * scale))
  canvas.height = Math.max(32, Math.round(bitmap.height * scale))
  const context = canvas.getContext('2d')!
  context.fillStyle = '#fff'
  context.fillRect(0, 0, canvas.width, canvas.height)
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()
  return { text: '', links: [], pageCount: 1, images: isBlank(canvas) ? [] : [toJpeg(canvas)], scanned: true }
}

/* Word -------------------------------------------------------------------- */

async function readDocx(bytes: Uint8Array<ArrayBuffer>) {
  const mammoth = await import('mammoth')
  let html: string
  try {
    html = (await mammoth.convertToHtml({ arrayBuffer: bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) })).value
  } catch {
    throw new ExtractError('damaged', 'We couldn’t open this Word file. Try saving it again, or export a PDF.')
  }
  const doc = new DOMParser().parseFromString(html, 'text/html')
  const lines: string[] = []
  const links = [...doc.querySelectorAll('a[href]')].map((a) => a.getAttribute('href')!).filter((href) => /^(https?:|mailto:)/i.test(href))
  const walk = (node: Element) => {
    for (const child of node.children) {
      const tag = child.tagName.toLowerCase()
      if (tag === 'table') {
        for (const row of child.querySelectorAll('tr')) {
          const cells = [...row.children].map((cell) => (cell.textContent ?? '').replace(/\s+/g, ' ').trim()).filter(Boolean)
          if (cells.length) lines.push(cells.join(' | '))
        }
      } else if (['p', 'li', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6'].includes(tag)) {
        const text = (child.textContent ?? '').replace(/\s+/g, ' ').trim()
        if (text) lines.push(tag === 'li' ? `• ${text}` : text)
      } else walk(child)
    }
  }
  walk(doc.body)
  return { text: lines.join('\n'), links, pageCount: 0, images: [], scanned: false }
}

function readText(bytes: Uint8Array) {
  const text = bytes[0] === 0xff && bytes[1] === 0xfe ? new TextDecoder('utf-16le').decode(bytes) : new TextDecoder('utf-8').decode(bytes)
  return { text: text.replace(/^\ufeff/, ''), links: [], pageCount: 0, images: [], scanned: false }
}

/* Entry point --------------------------------------------------------------- */

export async function extractResume(file: File): Promise<ExtractedResume> {
  if (file.size === 0) throw new ExtractError('empty', 'This file is empty.')
  if (file.size > MAX_BYTES) throw new ExtractError('too_large', 'This file is larger than 10 MB. Try a smaller PDF.')
  const bytes = new Uint8Array(await file.arrayBuffer())
  const mime = sniff(bytes)
  if (mime === 'doc') throw new ExtractError('old_word', 'This is an older Word file (.doc). Save it as .docx or PDF and upload that.')
  if (!mime) throw new ExtractError('unsupported', 'We can read PDF, Word (.docx), PNG, JPEG, WebP and text files.')
  const [hash, content] = await Promise.all([
    sha256Hex(bytes),
    mime === 'application/pdf' ? readPdf(bytes)
      : mime.startsWith('image/') ? readImage(bytes, mime)
        : mime === 'text/plain' ? Promise.resolve(readText(bytes))
          : readDocx(bytes),
  ])
  content.text = safeText(content.text)
  const meaningful = (content.text.match(/[\p{L}\p{N}]/gu) ?? []).length
  if (meaningful < 20 && content.images.length === 0) throw new ExtractError('no_text', 'We couldn’t find any text in this file. Try another file, or paste your resume.')
  return {
    mime, fileName: file.name.slice(0, 255) || 'resume', byteSize: file.size, sha256: hash,
    pageCount: content.pageCount, text: content.text, links: content.links.slice(0, 150), images: content.images, scanned: content.scanned, bytes,
  }
}
