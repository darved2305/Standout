import { z } from 'zod'

export const PASSWORD_MIN = 15
const PASSWORD_MAX_BYTES = 72
const common = new Set(['passwordpassword', 'password1234567890', 'qwertyuiopasdfgh', '123456789012345', '1234567890123456'])

export const emailSchema = z.string().trim().min(1, 'Enter your email.')
  .max(254, 'That email is too long.')
  .pipe(z.email('Enter a valid email address.'))
  .transform((value) => value.toLowerCase())

export function newPasswordError(password: string): string | undefined {
  if ([...password].length < PASSWORD_MIN) return 'Use at least 15 characters.'
  if (new TextEncoder().encode(password).length > PASSWORD_MAX_BYTES) return 'Use a shorter passphrase (72 bytes maximum).'
  if (common.has(password.toLowerCase()) || new Set(password).size === 1) return 'Choose a less common passphrase.'
}

const passwordSchema = z.string().superRefine((value, ctx) => {
  const error = newPasswordError(value)
  if (error) ctx.addIssue({ code: 'custom', message: error })
})

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, 'Enter your password.').max(1024),
})

export const signupSchema = z.object({
  name: z.string().trim().min(1, 'Enter the name you use.').max(80, 'Use 80 characters or fewer.'),
  email: emailSchema,
  password: passwordSchema,
})

export const recoverySchema = z.object({
  password: passwordSchema,
  confirmation: z.string(),
}).refine(({ password, confirmation }) => password === confirmation, {
  path: ['confirmation'], message: 'The passwords need to match.',
})

export function fieldErrors(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {}
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? 'form')
    if (!out[key]) out[key] = issue.message
  }
  return out
}
