import { Ban, Clock } from 'lucide-react'
import { contactMessage, contactStatus, spotsText, type ContactState } from '../../../../supabase/functions/_shared/outreach/contact.ts'

/**
 * Why a founder can't be written to right now, or a quiet count of how many
 * spots are taken. Counts only: it never says who else wrote.
 */
export function ContactNotice({ state, company, className = '' }: { state: ContactState | undefined; company?: string | null; className?: string }) {
  if (!state) return null
  const status = contactStatus(state)
  if (status.kind === 'open') {
    const text = spotsText(status)
    return text ? <p className={`text-xs text-ink-subtle ${className}`}>{text}</p> : null
  }
  const Icon = status.kind === 'opted_out' ? Ban : Clock
  return (
    <p role="status" className={`flex items-start gap-2 rounded-xl border border-line-strong bg-surface p-3 text-[13px] leading-snug text-ink ${className}`}>
      <Icon className="mt-0.5 size-4 shrink-0 text-ink-muted" aria-hidden />
      <span>{contactMessage(status, company)}</span>
    </p>
  )
}
