import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from 'react'
import { Link, type LinkProps } from 'react-router'
import { cn } from '@/lib/cn'

type Variant = 'primary' | 'secondary' | 'ghost' | 'inverted'
type Size = 'sm' | 'md' | 'lg' | 'xl'

const base =
  'inline-flex items-center justify-center gap-2 whitespace-nowrap font-medium transition-[background-color,box-shadow,transform,color] duration-150 active:scale-[0.98] disabled:pointer-events-none disabled:opacity-50 select-none'

const variants: Record<Variant, string> = {
  primary: 'bg-ink text-white border border-ink shadow-button hover:bg-[#3a3a3a]',
  secondary: 'bg-canvas text-ink border border-line-strong shadow-soft hover:bg-surface',
  ghost: 'text-ink hover:bg-surface-2/70',
  inverted: 'bg-white text-ink border border-white hover:bg-surface',
}

const sizes: Record<Size, string> = {
  sm: 'h-8 rounded-md px-3 text-[13px]',
  md: 'h-9 rounded-lg px-3.5 text-sm',
  lg: 'h-11 rounded-lg px-5 text-[15px]',
  xl: 'h-[60px] rounded-xl px-7 text-[19px] sm:text-xl',
}

export function buttonClass(variant: Variant = 'primary', size: Size = 'md', className?: string) {
  return cn(base, variants[variant], sizes[size], className)
}

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: Size }

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'primary', size = 'md', className, type = 'button', ...props },
  ref,
) {
  return <button ref={ref} type={type} className={buttonClass(variant, size, className)} {...props} />
})

export function ButtonLink({
  variant = 'primary',
  size = 'md',
  className,
  ...props
}: LinkProps & { variant?: Variant; size?: Size }) {
  return <Link className={buttonClass(variant, size, className)} {...props} />
}

/** Small "Label >" text button used under section headings, like Cal.com's "Read stories >". */
export function ChevronLink({ to, children, dark = false }: { to: string; children: ReactNode; dark?: boolean }) {
  return (
    <Link
      to={to}
      className={cn(
        'inline-flex h-8 items-center gap-1 rounded-md px-2.5 text-[13px] font-medium transition-colors',
        dark ? 'bg-ink text-white shadow-button hover:bg-[#3a3a3a]' : 'border border-line-strong bg-canvas text-ink shadow-soft hover:bg-surface',
      )}
    >
      {children}
      <svg viewBox="0 0 16 16" className="size-3" aria-hidden>
        <path d="M6 3.5 10.5 8 6 12.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </Link>
  )
}
