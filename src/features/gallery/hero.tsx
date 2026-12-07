import type { ReactNode } from 'react'
import { LiveBadge } from '@/features/ui/chip'
import { cx } from '@/features/ui/cx'
import { textOn } from '@/lib/color'
import type { TitleStyle } from '@/modules/events/look'

type Props = {
  name: string
  coverUrl: string | null
  accent?: string
  /** Guests can still add photos. */
  live?: boolean
  /** Above the title, e.g. the date. */
  meta?: ReactNode
  /** Below the title, e.g. how many photos. */
  footnote?: ReactNode
  /** Classic sets the name in a serif italic. */
  titleStyle?: TitleStyle
}

/** The event's cover band: its photo if there is one, its colour if not. */
export function Hero({ name, coverUrl, accent = '#1f3b2d', live, meta, footnote, titleStyle = 'modern' }: Props) {
  const ink = coverUrl ? '#ffffff' : textOn(accent)
  return (
    <header
      className="relative isolate overflow-hidden rounded-b-sheet"
      style={{ background: accent, color: ink }}
    >
      {coverUrl && (
        <>
          <img src={coverUrl} alt="" className="absolute inset-0 -z-10 size-full object-cover" />
          <span aria-hidden className="absolute inset-0 -z-10 bg-[linear-gradient(to_bottom,rgb(0_0_0/0.3),transparent_35%,rgb(0_0_0/0.6))]" />
        </>
      )}
      <div className="mx-auto flex min-h-[250px] max-w-6xl flex-col justify-end gap-2 px-5 pt-16 pb-6">
        {(live || meta) && (
          <p className="flex flex-wrap items-center gap-2.5 text-[13px] font-medium">
            {live && <LiveBadge />}
            {meta && <span className={cx(coverUrl && 'drop-shadow-sm')}>{meta}</span>}
          </p>
        )}
        <h1
          className={cx(
            'text-[clamp(2.25rem,9vw,4rem)] leading-[0.95]',
            titleStyle === 'classic' ? 'font-serif font-normal tracking-[-0.01em] italic' : 'font-extrabold',
          )}
        >
          {name}
        </h1>
        {footnote && <p className="text-[13px] opacity-90">{footnote}</p>}
      </div>
    </header>
  )
}
