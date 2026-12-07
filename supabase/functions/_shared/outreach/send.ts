import type { EmailStatus } from '../emails/score.ts'

/**
 * During the assignment nothing may reach a real founder. The recipient is
 * fixed here, in code the browser can't change: every test message goes to the
 * signed-in student's own address, with the founder shown only in the subject.
 */

export type TestMessage = { to: string[]; subject: string; text: string }

const clean = (value: string) => value.replace(/[\r\n]+/g, ' ').trim()

export function buildTestMessage(input: { userEmail: string; founderName: string; founderEmail: string; status: EmailStatus; subject: string; body: string; optOutUrl?: string }): TestMessage {
  const subject = `[TEST → ${clean(input.founderName)}] ${clean(input.subject)}`.slice(0, 200)
  const text = [
    `TEST SEND. This message went only to you.`,
    `It would have gone to ${clean(input.founderName)} <${clean(input.founderEmail)}> (address status: ${input.status}).`,
    '',
    '------------------------------------------------------------',
    '',
    input.body.replace(/\r\n/g, '\n'),
    ...(input.optOutUrl ? ['', '--', `Don’t want emails like this? Opt out: ${input.optOutUrl}`] : []),
  ].join('\n')
  return { to: [input.userEmail], subject, text }
}

/** Last check before anything leaves: every recipient must be the student's own address. */
export function assertSelfOnly(message: { to: string[]; cc?: string[]; bcc?: string[] }, userEmail: string): void {
  const everyone = [...message.to, ...(message.cc ?? []), ...(message.bcc ?? [])]
  if (everyone.length === 0 || everyone.some((address) => address.trim().toLowerCase() !== userEmail.trim().toLowerCase())) {
    throw new Error('Refusing to send: recipient is not the signed-in student')
  }
}

export function sendDecision(status: EmailStatus | null, confirmRisky: boolean): { ok: true } | { ok: false; code: 'no_email' | 'email_blocked' | 'confirm_risky'; message: string } {
  if (status === null) return { ok: false, code: 'no_email', message: 'We don’t have an address for this founder yet.' }
  if (status === 'invalid') return { ok: false, code: 'email_blocked', message: 'The only address we found for this founder does not work.' }
  if (status === 'unknown') return { ok: false, code: 'email_blocked', message: 'We could not confirm any address for this founder, so we won’t send. Try their LinkedIn instead.' }
  if (status === 'risky' && !confirmRisky) return { ok: false, code: 'confirm_risky', message: 'This domain accepts any address, so we can’t tell if it reaches them. Confirm to send anyway.' }
  return { ok: true }
}
