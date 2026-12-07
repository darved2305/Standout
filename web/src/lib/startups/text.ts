/** Lowercase, punctuation-free; "React.js", "ReactJS" and "react" all compare equal. */
export const norm = (value: string) => value.toLowerCase().replace(/[^a-z0-9+#.]+/g, ' ').trim().replace(/(\.js|js)$/, '').replace(/\.$/, '').trim()

export function ago(iso: string | null, now = Date.now()): string {
  if (!iso || Number.isNaN(Date.parse(iso))) return ''
  const minutes = Math.max(0, Math.round((now - Date.parse(iso)) / 60000))
  if (minutes < 1) return 'just now'
  if (minutes < 60) return `${minutes} min ago`
  const hours = Math.round(minutes / 60)
  if (hours < 48) return `${hours} h ago`
  const days = Math.round(hours / 24)
  return days < 60 ? `${days} days ago` : `${Math.round(days / 30)} months ago`
}
