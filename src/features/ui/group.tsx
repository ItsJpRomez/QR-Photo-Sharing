import Link from 'next/link'
import type { ReactNode } from 'react'
import { cx } from './cx'

/** A white card of rows, with an optional mono heading above it. */
export function Group({ title, children, className }: { title?: string; children: ReactNode; className?: string }) {
  const card = <div className={cx('divide-y divide-line-soft rounded-card bg-sheet px-[18px]', className)}>{children}</div>
  if (!title) return card
  return (
    <section className="grid gap-2.5">
      <h2 className="px-1 font-mono text-[10.5px] font-medium tracking-[0.14em] text-ink-soft uppercase">{title}</h2>
      {card}
    </section>
  )
}

type RowProps = { title: ReactNode; hint?: ReactNode; end?: ReactNode }

function RowText({ title, hint }: Omit<RowProps, 'end'>) {
  return (
    <span className="grid min-w-0 gap-0.5">
      <span className="font-display text-[15px] font-bold">{title}</span>
      {hint && <span className="text-[13px] text-ink-soft">{hint}</span>}
    </span>
  )
}

/** One line in a Group: what it is on the left, a value or action on the right. */
export function Row({ title, hint, end }: RowProps) {
  return (
    <div className="flex min-h-16 items-center justify-between gap-4 py-3">
      <RowText title={title} hint={hint} />
      {end && <span className="shrink-0 whitespace-nowrap">{end}</span>}
    </div>
  )
}

/** A Row that goes somewhere. */
export function LinkRow({ href, title, hint, className }: RowProps & { href: string; className?: string }) {
  return (
    <Link href={href} className={cx('group flex min-h-16 items-center justify-between gap-4 py-3', className)}>
      <RowText title={<span className="group-hover:underline">{title}</span>} hint={hint} />
      <span aria-hidden className="text-xl">
        →
      </span>
    </Link>
  )
}
