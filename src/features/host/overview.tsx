'use client'

import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useMemo } from 'react'
import { qk } from '@/features/gallery/cache'
import { usePhotos } from '@/features/gallery/queries'
import { Button, ButtonLink } from '@/features/ui/button'
import { Group, LinkRow } from '@/features/ui/group'
import { Notice } from '@/features/ui/field'
import { Switch } from '@/features/ui/switch'
import { api } from '@/lib/api'
import type { HostEventDto } from '@/modules/events/events'
import type { OpenEventDto } from '@/modules/events/view'
import type { Operation } from '@/modules/photos/moderation'
import { closingTime } from './format'
import { useGalleryEvent } from './host-photos'
import { eventPath, useEventChange, useHostEvent } from './queries'

function Stat({ value, label, warm }: { value: number; label: string; warm?: boolean }) {
  return (
    <div className="grid gap-1">
      <dt className="order-2 text-[13px] text-mist">{label}</dt>
      <dd className={`order-1 font-display text-[34px] leading-none font-extrabold tracking-[-0.04em] ${warm ? 'text-peach' : ''}`}>
        {value.toLocaleString('en')}
      </dd>
    </div>
  )
}

/** Photos held for the host's OK, to let through or keep back one at a time, or all at once. */
function Waiting({ id, event }: { id: string; event: OpenEventDto }) {
  const waiting = usePhotos(event.code, 'waiting', 'newest')
  const list = useMemo(() => waiting.data?.pages.flatMap((p) => p.items) ?? [], [waiting.data])
  const client = useQueryClient()
  // The counts and every list of photos change with what's let through.
  const refresh = () =>
    Promise.all([client.invalidateQueries({ queryKey: qk.event(event.code) }), client.invalidateQueries({ queryKey: qk.allPhotos(event.code) })])
  const change = useMutation({
    mutationFn: ({ ids, op }: { ids: string[]; op: Operation }) => api(eventPath(id, '/moderate'), { method: 'POST', body: { ids, op } }),
    onSettled: refresh,
  })
  const approveAll = useMutation({
    mutationFn: () => api(eventPath(id, '/approve-all'), { method: 'POST' }),
    onSettled: refresh,
  })
  if (!list.length) return null
  const busy = change.isPending || approveAll.isPending
  return (
    <section aria-labelledby="waiting" className="grid gap-3">
      <div className="flex items-center justify-between gap-4">
        <h2 id="waiting" className="text-xl font-extrabold tracking-[-0.03em]">
          Waiting for your OK
        </h2>
        <Button variant="quiet" size="sm" disabled={busy} onClick={() => approveAll.mutate()}>
          Approve all {list.length}
        </Button>
      </div>
      {(change.error ?? approveAll.error) && <Notice tone="danger">{(change.error ?? approveAll.error)!.message}</Notice>}
      <ul className="no-scrollbar -mx-4 flex gap-2.5 overflow-x-auto px-4 pb-1">
        {list.map((photo) => (
          <li key={photo.id} className="grid w-[150px] shrink-0 gap-2">
            <span className="block aspect-[5/6] overflow-hidden rounded-[18px] bg-pine-wash">
              {photo.thumbUrl && <img src={photo.thumbUrl} alt={`Photo by ${photo.uploader}`} className="size-full object-cover" />}
            </span>
            <span className="truncate text-[13px] font-semibold">{photo.uploader}</span>
            <span className="grid grid-cols-2 gap-1.5">
              <Button
                size="sm"
                className="!min-h-10 !px-2"
                aria-label={`Show photo by ${photo.uploader}`}
                disabled={busy}
                onClick={() => change.mutate({ ids: [photo.id], op: { kind: 'approve' } })}
              >
                Show
              </Button>
              <Button
                size="sm"
                variant="secondary"
                className="!min-h-10 !bg-sheet !px-2"
                aria-label={`Hide photo by ${photo.uploader}`}
                disabled={busy}
                onClick={() => change.mutate({ ids: [photo.id], op: { kind: 'hide' } })}
              >
                Hide
              </Button>
            </span>
          </li>
        ))}
      </ul>
    </section>
  )
}

function Controls({ host }: { host: HostEventDto }) {
  const freeze = useEventChange(host.id, (frozen: boolean) => api<HostEventDto>(eventPath(host.id, '/frozen'), { method: 'PUT', body: { frozen } }))
  return (
    <>
      {freeze.error && <Notice tone="danger">{freeze.error.message}</Notice>}
      <Group>
        <Switch
          label={host.frozen ? 'Uploads are closed' : 'Uploads are open'}
          hint={
            host.frozen
              ? 'Guests can look, but not add photos.'
              : host.closesAt
                ? `Closing automatically ${closingTime(host.closesAt, host.timeZone)}`
                : 'Guests can add photos until you close them.'
          }
          checked={!host.frozen}
          disabled={freeze.isPending}
          onChange={(open) => freeze.mutate(!open)}
        />
        <LinkRow href={`/host/events/${host.id}/settings`} title="Album controls" hint="PIN, approvals, privacy" />
      </Group>
    </>
  )
}

/** What the host checks during the event: how it's going, what needs them, and the main switches. */
export function Overview({ id }: { id: string }) {
  const { data: host } = useHostEvent(id)
  const { data: event } = useGalleryEvent(host?.code)
  if (!host || !event) return null
  const showReview = event.features.approval
  return (
    <div className="grid gap-6">
      <dl className={`grid gap-4 rounded-card bg-pine px-6 py-5 text-paper ${showReview ? 'grid-cols-3' : 'grid-cols-2'}`}>
        <Stat value={event.stats.photos} label={event.stats.photos === 1 ? 'photo' : 'photos'} />
        <Stat value={event.stats.guests} label={event.stats.guests === 1 ? 'guest' : 'guests'} />
        {showReview && <WaitingCount event={event} />}
      </dl>
      <Waiting id={id} event={event} />
      <Controls host={host} />
      {event.stats.photos > 0 && (
        <ButtonLink href={`/host/events/${id}/export`}>
          Download all {event.stats.photos.toLocaleString('en')} {event.stats.photos === 1 ? 'original' : 'originals'}
        </ButtonLink>
      )}
    </div>
  )
}

function WaitingCount({ event }: { event: OpenEventDto }) {
  const waiting = usePhotos(event.code, 'waiting', 'newest')
  const n = waiting.data?.pages.reduce((sum, p) => sum + p.items.length, 0) ?? 0
  return <Stat value={n} label="to review" warm={n > 0} />
}
