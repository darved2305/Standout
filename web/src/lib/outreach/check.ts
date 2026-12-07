import { useEffect, useMemo, useState } from 'react'
import type { Fact } from '@shared/outreach/compose.ts'
import { lintEmail, type Draft, type Lint } from '@shared/outreach/lint.ts'
import type { SavedCheck } from '@shared/outreach/read.ts'
import { callFunction, type Outreach } from './data'

export const runEmailCheck = (outreachId: string, draft: Draft) =>
  callFunction<{ check: SavedCheck; status: 'ok' | 'unavailable' }>('email-check', { outreach_id: outreachId, ...draft })

/** The instant checks for what the student has typed, recomputed a moment after they stop typing. */
export function useLint(row: Outreach, draft: Draft): Lint {
  const [settled, setSettled] = useState(draft)
  useEffect(() => {
    const timer = setTimeout(() => setSettled({ subject: draft.subject, body: draft.body }), 250)
    return () => clearTimeout(timer)
  }, [draft.subject, draft.body])
  const founder = row.startup_founders?.full_name ?? ''
  const company = row.startups?.name ?? ''
  return useMemo(() => lintEmail(settled, { facts: row.facts as Fact[], founder, company }), [settled, row.facts, founder, company])
}
