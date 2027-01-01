import Link from 'next/link'
import type { ComponentProps } from 'react'
import { cx } from './cx'

const VARIANTS = {
  primary: 'bg-pine text-paper shadow-cta hover:bg-pine-deep disabled:bg-line-strong disabled:shadow-none',
  secondary: 'bg-sheet text-ink hover:bg-pine-wash disabled:text-ink-soft disabled:bg-sheet/60',
  accent: 'bg-clay text-white hover:bg-clay-ink disabled:bg-line-strong',
  danger: 'bg-transparent text-clay-ink ring-2 ring-clay ring-inset hover:bg-clay-wash disabled:text-ink-soft disabled:ring-line',
  quiet: 'text-clay-ink hover:bg-clay-wash disabled:text-ink-soft',
}
const SIZES = { md: 'min-h-14 px-6 text-[17px] font-extrabold', sm: 'min-h-11 px-4 text-sm font-bold' }

type Look = { variant?: keyof typeof VARIANTS; size?: keyof typeof SIZES }

export function buttonClass({ variant = 'primary', size = 'md' }: Look = {}): string {
  return cx(
    'inline-flex items-center justify-center gap-2 rounded-control font-display transition-colors',
    VARIANTS[variant],
    SIZES[size],
  )
}

export function Button({ variant, size, className, type = 'button', ...rest }: ComponentProps<'button'> & Look) {
  return <button type={type} className={cx(buttonClass({ variant, size }), className)} {...rest} />
}

export function ButtonLink({ variant, size, className, ...rest }: ComponentProps<typeof Link> & Look) {
  return <Link className={cx(buttonClass({ variant, size }), className)} {...rest} />
}
