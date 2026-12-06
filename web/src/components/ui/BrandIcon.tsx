import {
  siGmail,
  siGooglegemini,
  siOllama,
  siSupabase,
  siGithub,
  siYcombinator,
  siWikidata,
  siGreenhouse,
  siMeta,
  siHuggingface,
  siQwen,
  siPostgresql,
  siGooglecalendar,
  siFastapi,
  siReact,
  siDocker,
  type SimpleIcon,
} from 'simple-icons'
import { cn } from '@/lib/cn'

/**
 * Real brand marks from simple-icons (CC0 path data). Logos are used only to
 * name the services and models Standout actually uses (nominative use).
 */
export const brands = {
  gmail: { icon: siGmail, label: 'Gmail' },
  gemma: { icon: siGooglegemini, label: 'Gemma' },
  ollama: { icon: siOllama, label: 'Ollama' },
  supabase: { icon: siSupabase, label: 'Supabase' },
  github: { icon: siGithub, label: 'GitHub' },
  yc: { icon: siYcombinator, label: 'Y Combinator' },
  hn: { icon: siYcombinator, label: 'Hacker News' },
  wikidata: { icon: siWikidata, label: 'Wikidata' },
  greenhouse: { icon: siGreenhouse, label: 'Greenhouse' },
  llama: { icon: siMeta, label: 'Llama' },
  huggingface: { icon: siHuggingface, label: 'Hugging Face' },
  qwen: { icon: siQwen, label: 'Qwen' },
  postgres: { icon: siPostgresql, label: 'Postgres' },
  gcal: { icon: siGooglecalendar, label: 'Google Calendar' },
  fastapi: { icon: siFastapi, label: 'FastAPI' },
  react: { icon: siReact, label: 'React' },
  docker: { icon: siDocker, label: 'Docker' },
} satisfies Record<string, { icon: SimpleIcon; label: string }>

export type BrandKey = keyof typeof brands

/** A brand logo in its own colour, or in currentColor when mono. */
export function BrandIcon({ name, mono = false, className }: { name: BrandKey; mono?: boolean; className?: string }) {
  const { icon, label } = brands[name]
  return (
    <svg viewBox="0 0 24 24" role="img" aria-label={label} className={cn('size-5 shrink-0', className)} fill={mono ? 'currentColor' : `#${icon.hex}`}>
      <path d={icon.path} />
    </svg>
  )
}

/** White rounded app-icon tile holding a brand logo, as in Cal.com's integration hub. */
export function BrandTile({ name, size = 'md', className }: { name: BrandKey; size?: 'sm' | 'md' | 'lg'; className?: string }) {
  const box = size === 'lg' ? 'size-[60px] rounded-[16px]' : size === 'md' ? 'size-11 rounded-xl' : 'size-8 rounded-lg'
  const ico = size === 'lg' ? 'size-7' : size === 'md' ? 'size-5' : 'size-4'
  return (
    <span className={cn('grid place-items-center bg-canvas shadow-soft ring-1 ring-black/[0.06]', box, className)}>
      <BrandIcon name={name} className={ico} />
    </span>
  )
}
