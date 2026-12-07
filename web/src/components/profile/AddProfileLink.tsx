import { Check, Link2 } from 'lucide-react'
import { addProfileLine } from '@shared/profile/handle.ts'
import { Button } from '@/components/ui/Button'
import { profileUrl, usePublicSettings } from '@/lib/profile/public'

/** Adds the student's public profile link to an email. Appears only while the profile is public. */
export function AddProfileLink({ body, onChange }: { body: string; onChange: (next: string) => void }) {
  const { state } = usePublicSettings()
  if (state.kind !== 'ready' || !state.settings?.enabled) return null
  const url = profileUrl(state.settings.handle)
  const added = body.includes(url)
  return (
    <Button variant="secondary" size="lg" disabled={added} onClick={() => onChange(addProfileLine(body, url))}>
      {added ? <Check className="size-4" aria-hidden /> : <Link2 className="size-4" aria-hidden />} {added ? 'Profile link added' : 'Add my profile link'}
    </Button>
  )
}
