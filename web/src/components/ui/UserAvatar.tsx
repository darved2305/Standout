import { useState } from 'react'
import type { User } from '@supabase/supabase-js'
import { UserRound } from 'lucide-react'
import { cn } from '@/lib/cn'

const photoHosts = new Set(['lh3.googleusercontent.com'])

/** The photo from the user's identity provider, if it comes from a trusted host. */
export function accountPhoto(user: User | null | undefined, size = 192): string | undefined {
  const meta = user?.user_metadata ?? {}
  const raw = typeof meta.avatar_url === 'string' ? meta.avatar_url : typeof meta.picture === 'string' ? meta.picture : ''
  try {
    const url = new URL(raw)
    if (url.protocol !== 'https:' || !photoHosts.has(url.hostname)) return undefined
    // Google photo URLs end in a size directive such as "=s96-c". Ask for a sharper copy.
    url.pathname = url.pathname.replace(/=s\d+(-c)?$/, `=s${size}-c`)
    return url.href
  } catch {
    return undefined
  }
}

export function UserAvatar({ name, photo, className }: { name: string; photo?: string; className?: string }) {
  const [failed, setFailed] = useState<string>()
  const initial = [...name.trim()][0]
  const showPhoto = photo && failed !== photo
  return (
    <span className={cn('grid size-11 shrink-0 place-items-center overflow-hidden rounded-xl bg-surface text-ink', className)} aria-hidden>
      {showPhoto
        ? <img src={photo} alt="" referrerPolicy="no-referrer" decoding="async" className="size-full object-cover" onError={() => setFailed(photo)} />
        : initial ? <span className="display text-xl uppercase">{initial}</span> : <UserRound className="size-5" />}
    </span>
  )
}
