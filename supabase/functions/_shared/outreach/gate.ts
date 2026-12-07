import { admin, HttpError } from '../http.ts'
import { contactMessage, contactStatus, type ContactState } from './contact.ts'

/** Refuses when the founder opted out, or already heard from the most students allowed and this student is not one of them. */
export async function requireContactAllowed(userId: string, founderId: string, company: string): Promise<ContactState> {
  const { data, error } = await admin.rpc('contact_state_for', { p_user: userId, p_founder_ids: [founderId] }).single<ContactState>()
  if (error || !data) throw new Error(`contact check failed: ${error?.message ?? 'no row'}`)
  const status = contactStatus(data)
  if (status.kind === 'open') return data
  throw new HttpError(status.kind === 'opted_out' ? 403 : 409, status.kind === 'opted_out' ? 'opted_out' : 'at_limit', contactMessage(status, company))
}

/** The database enforces the same rule when a row is written; this turns its refusal into the same answer the check gives. */
export function contactRefusal(error: { message: string; hint?: string }): HttpError | null {
  if (error.hint === 'opted_out') return new HttpError(403, 'opted_out', error.message)
  if (error.hint === 'at_limit') return new HttpError(409, 'at_limit', 'This founder has already heard from as many students as we allow. Try again later.')
  return null
}
