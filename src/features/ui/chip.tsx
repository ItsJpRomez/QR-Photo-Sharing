import type { ComponentProps, ReactNode } from 'react'
import { cx } from './cx'

type Tone = 'ink' | 'pine'

export function chipClass(on: boolean, tone: Tone = 'ink'): string {
  return cx(
    'inline-flex min-h-11 shrink-0 items-center justify-center gap-1.5 rounded-full px-3.5 font-display text-sm font-bold whitespace-nowrap transition-colors',
    on ? (tone === 'ink' ? 'bg-ink text-paper' : 'bg-pine text-paper') : 'bg-sheet text-ink hover:bg-pine-wash',
  )
}

type ChipProps = ComponentProps<'button'> & { on?: boolean; tone?: Tone }

/** A pill to pick one of a few options. Say which is chosen with aria-pressed or aria-current. */
export function Chip({ on = false, tone, className, type = 'button', ...rest }: ChipProps) {
  return <button type={type} className={cx(chipClass(on, tone), className)} {...rest} />
}

/** Small mono label above a heading. */
export function Eyebrow({ children, onDark, className }: { children: ReactNode; onDark?: boolean; className?: string }) {
  return (
    <p className={cx('font-mono text-[10.5px] font-medium tracking-[0.14em] uppercase', onDark ? 'text-peach' : 'text-clay-ink', className)}>
      {children}
    </p>
  )
}

/** Shown while guests can still add photos. */
export function LiveBadge({ className }: { className?: string }) {
  return (
    <span className={cx('inline-flex items-center gap-1.5 rounded-full bg-clay px-2.5 py-1 text-xs font-bold text-white', className)}>
      <span aria-hidden className="size-1.5 rounded-full bg-white" />
      Live
    </span>
  )
}

/** The wordmark, with its clay full stop. */
export function Wordmark({ name = 'gather', className }: { name?: string; className?: string }) {
  return (
    <span className={cx('font-display text-[26px] leading-none font-extrabold tracking-[-0.05em]', className)}>
      {name}
      <span className="text-clay">.</span>
    </span>
  )
}
