'use client'

import { Button } from '@/features/ui/button'
import { Notice } from '@/features/ui/field'
import { plural } from '@/features/host/format'
import type { MomentDto } from '@/modules/photos/people'
import type { PhotoDto } from '@/modules/photos/query'
import { PhotoImage } from '@/features/photo/photo-image'
import { Avatar, firstName } from './people'
import { tileLabel } from './photo-grid'
import { useMoments } from './queries'
import { setAddress } from './use-address'

const timeOf = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' })

type Open = (id: string) => void
type Stale = (id: string) => void

function Tile({ photo, onOpen, onStale, className }: { photo: PhotoDto; onOpen: Open; onStale: Stale; className: string }) {
  return (
    <button
      type="button"
      data-photo={photo.id}
      aria-label={tileLabel(photo)}
      onClick={() => onOpen(photo.id)}
      className={`relative isolate block overflow-hidden bg-pine-wash ${className}`}
    >
      <PhotoImage photo={photo} size="thumb" onStale={onStale} className="absolute inset-0 size-full" />
    </button>
  )
}

function Moment({ moment, onOpen, onStale }: { moment: MomentDto; onOpen: Open; onStale: Stale }) {
  const [lead, second, third] = moment.photos
  const more = moment.count - moment.photos.length
  const view = moment.id === null ? 'loose' : `album:${moment.id}`
  const titleId = `moment-${moment.id ?? 'loose'}`
  if (!lead) return null
  return (
    <section aria-labelledby={titleId} className="grid gap-3">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id={titleId} className="min-w-0 truncate text-[19px] font-extrabold tracking-[-0.02em]">
          <a
            href={`?view=${encodeURIComponent(view)}`}
            onClick={(e) => {
              if (e.metaKey || e.ctrlKey || e.shiftKey) return
              e.preventDefault()
              setAddress({ view })
            }}
            className="hover:underline"
          >
            {moment.name}
          </a>
        </h2>
        <p className="shrink-0 text-[13px] text-ink-soft">
          {timeOf.format(new Date(moment.lastAt))} · {plural(moment.count, 'photo')}
        </p>
      </div>
      <div className="grid grid-cols-[2fr_1fr] gap-2">
        <div className="relative">
          <Tile photo={lead} onOpen={onOpen} onStale={onStale} className="aspect-[220/250] w-full rounded-[22px]" />
          {/* Beside the button, not in it: the button already says who took it. */}
          <span aria-hidden className="pointer-events-none absolute bottom-2.5 left-2.5 flex max-w-[calc(100%-1.25rem)] items-center gap-1.5 rounded-full bg-sheet py-1 pr-3 pl-1 text-[12.5px] font-semibold text-ink shadow-chip">
            <Avatar id={lead.uploaderId} name={lead.uploader} className="size-6 text-[10px]" />
            <span className="truncate">{firstName(lead.uploader)}</span>
          </span>
        </div>
        <div className="grid grid-rows-2 gap-2">
          {second ? <Tile photo={second} onOpen={onOpen} onStale={onStale} className="rounded-[18px]" /> : <span aria-hidden className="rounded-[18px] bg-pine-wash/60" />}
          {third && more > 0 ? (
            <span className="relative block overflow-hidden rounded-[18px]">
              <Tile photo={third} onOpen={onOpen} onStale={onStale} className="size-full" />
              <button
                type="button"
                onClick={() => setAddress({ view })}
                className="absolute inset-0 grid place-items-center bg-ink/45 font-display text-2xl font-extrabold text-white hover:bg-ink/55"
              >
                <span aria-hidden>+{more}</span>
                <span className="sr-only">
                  See all {moment.count} photos in {moment.name}
                </span>
              </button>
            </span>
          ) : third ? (
            <Tile photo={third} onOpen={onOpen} onStale={onStale} className="rounded-[18px]" />
          ) : (
            <span aria-hidden className="rounded-[18px] bg-pine-wash/60" />
          )}
        </div>
      </div>
    </section>
  )
}

/** The album grouped by moment, the busiest-lately first. */
export function Moments({ code, onOpen, onStale, empty }: { code: string; onOpen: Open; onStale: Stale; empty: string }) {
  const moments = useMoments(code, true)
  if (moments.error)
    return (
      <div className="mx-auto grid max-w-md gap-3 p-6">
        <Notice tone="danger">{moments.error.message}</Notice>
        <Button variant="secondary" onClick={() => moments.refetch()}>
          Try again
        </Button>
      </div>
    )
  if (!moments.data)
    return (
      <p role="status" className="p-8 text-center text-ink-soft">
        Loading photos…
      </p>
    )
  if (!moments.data.length) return <p className="px-6 py-16 text-center font-display text-2xl font-extrabold text-balance">{empty}</p>
  return (
    <div className="mx-auto grid max-w-xl gap-8 px-5 pt-2">
      {moments.data.map((m) => (
        <Moment key={m.id ?? 'loose'} moment={m} onOpen={onOpen} onStale={onStale} />
      ))}
    </div>
  )
}
