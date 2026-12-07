'use client'

import Link from 'next/link'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Button, ButtonLink } from '@/features/ui/button'
import { Eyebrow, LiveBadge } from '@/features/ui/chip'
import { Notice } from '@/features/ui/field'
import type { HostEventDto } from '@/modules/events/events'
import { formatDate, plural } from './format'
import { api } from '@/lib/api'
import { eventPath, hk, useHostEvents } from './queries'

function EventCard({ event }: { event: HostEventDto }) {
  return (
    <li>
      <Link href={`/host/events/${event.id}`} className="group flex items-center gap-4 rounded-card bg-sheet p-3 pr-5 hover:bg-white/70">
        {/* The event's own colour stands in until there is a cover photo. */}
        <span className="size-20 shrink-0 overflow-hidden rounded-[16px] sm:size-24" style={{ background: event.accent }}>
          {event.coverUrl && <img src={event.coverUrl} alt="" className="size-full object-cover" />}
        </span>
        <span className="grid min-w-0 flex-1 gap-1">
          <span className="truncate font-display text-lg leading-tight font-extrabold tracking-[-0.03em] group-hover:underline">{event.name}</span>
          <span className="text-[13px] text-ink-soft">
            {formatDate(event.eventDate)} · {plural(event.usedPhotos, 'photo')}
          </span>
        </span>
        {event.frozen ? (
          <span className="shrink-0 rounded-full bg-paper px-3 py-1 font-display text-xs font-bold text-ink-soft">Closed</span>
        ) : (
          <LiveBadge className="shrink-0" />
        )}
      </Link>
    </li>
  )
}

const DAY_MS = 86_400_000

function DeletedEvent({ event }: { event: HostEventDto }) {
  const client = useQueryClient()
  const undo = useMutation({
    mutationFn: () => api(eventPath(event.id, '/restore'), { method: 'POST' }),
    onSettled: () => client.invalidateQueries({ queryKey: hk.events }),
  })
  const until = new Date(new Date(event.deletedAt!).getTime() + 7 * DAY_MS)
  return (
    <li className="flex flex-wrap items-center justify-between gap-3 py-3">
      <span>
        <span className="font-display font-bold">{event.name}</span>{' '}
        <span className="text-[13px] text-ink-soft">deleted for good on {new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(until)}</span>
        {undo.error && <span className="block text-danger">{undo.error.message}</span>}
      </span>
      <Button variant="secondary" size="sm" disabled={undo.isPending} onClick={() => undo.mutate()}>
        Undo delete
      </Button>
    </li>
  )
}

export function Dashboard() {
  const { data, error, isPending } = useHostEvents()
  const active = data?.filter((e) => !e.deletedAt) ?? []
  const deleted = data?.filter((e) => e.deletedAt) ?? []
  return (
    <main className="mx-auto grid max-w-3xl gap-7 px-4 pt-6 pb-12">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="grid gap-2">
          <Eyebrow>Hosting</Eyebrow>
          <h1 className="text-[34px] leading-none font-extrabold tracking-[-0.04em]">Your events</h1>
        </div>
        <ButtonLink href="/host/new">Create event</ButtonLink>
      </div>
      {error && <Notice tone="danger">{error.message}</Notice>}
      {isPending && <p role="status">Loading your events…</p>}
      {data && active.length === 0 && (
        <div className="grid justify-items-start gap-2 rounded-card bg-sheet px-6 py-8">
          <h2 className="text-xl font-extrabold tracking-[-0.03em]">No events yet</h2>
          <p className="text-ink-soft">Create one to get its QR code and start collecting photos.</p>
        </div>
      )}
      <ul className="grid gap-2.5">
        {active.map((e) => (
          <EventCard key={e.id} event={e} />
        ))}
      </ul>
      {deleted.length > 0 && (
        <section className="grid gap-2.5">
          <h2 className="px-1 font-mono text-[10.5px] font-medium tracking-[0.14em] text-ink-soft uppercase">Recently deleted</h2>
          <ul className="divide-y divide-line-soft rounded-card bg-sheet px-[18px]">
            {deleted.map((e) => (
              <DeletedEvent key={e.id} event={e} />
            ))}
          </ul>
        </section>
      )}
    </main>
  )
}
