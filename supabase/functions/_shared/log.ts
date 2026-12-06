/**
 * One JSON object per line, so Supabase's log explorer can filter on any field.
 * Never log resume text, file contents, tokens or API keys: IDs, sizes,
 * timings and outcomes only.
 */
export function log(level: 'debug' | 'info' | 'warn' | 'error', event: string, fields: Record<string, unknown> = {}) {
  const line = JSON.stringify({ level, event, at: new Date().toISOString(), ...fields })
  if (level === 'error') console.error(line)
  else if (level === 'warn') console.warn(line)
  else console.log(line)
}
