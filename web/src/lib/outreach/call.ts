import { useCallback, useEffect, useState } from 'react'
import { supabase } from '@/lib/auth/client'
import type { Brief, Summary, Turn } from '@shared/call/types.ts'
import { callFunction } from './data'

export type { Brief, Feedback, Summary, Turn } from '@shared/call/types.ts'
export { briefAsNotes } from '@shared/call/notes.ts'
export { QUESTIONS_PER_CALL } from '@shared/call/types.ts'

export type Session = { id: string; outreach_id: string; status: 'active' | 'done'; turns: Turn[]; summary: Summary | null; created_at: string }
export type SavedBrief = { brief: Brief; complete: boolean; generated_at: string }

export const buildBrief = (outreach_id: string, refresh = false) =>
  callFunction<SavedBrief & { dropped?: string[] }>('call-prep', { outreach_id, refresh })
export const startPractice = (outreach_id: string) => callFunction<{ session: Session }>('call-practice', { action: 'start', outreach_id })
export const answerPractice = (session_id: string, answer: string) => callFunction<{ session: Session }>('call-practice', { action: 'answer', session_id, answer })

/** What the student already has for this email: the saved brief and their latest practice call. */
export function useCallPrep(outreachId: string) {
  const [state, setState] = useState<{ brief: SavedBrief | null; session: Session | null; practised: number } | null>(null)
  const load = useCallback(async () => {
    if (!supabase) return
    const [brief, sessions] = await Promise.all([
      supabase.from('call_briefs').select('brief, updated_at').eq('outreach_id', outreachId).maybeSingle(),
      supabase.from('call_practice').select('id, outreach_id, status, turns, summary, created_at').eq('outreach_id', outreachId).order('created_at', { ascending: false }).limit(20),
    ])
    const list = (sessions.data ?? []) as Session[]
    setState({
      brief: brief.data ? { brief: brief.data.brief as Brief, complete: true, generated_at: brief.data.updated_at } : null,
      session: list[0] ?? null,
      practised: list.filter((s) => s.status === 'done').length,
    })
  }, [outreachId])
  useEffect(() => { void load() }, [load])
  return { state, reload: load, set: setState }
}
