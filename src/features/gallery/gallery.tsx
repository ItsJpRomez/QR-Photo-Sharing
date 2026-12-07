'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { getQueue } from '@/features/upload-queue/use-queue'
import { Viewer } from '@/features/photo/viewer'
import { plural } from '@/features/host/format'
import { Button } from '@/features/ui/button'
import { Notice } from '@/features/ui/field'
import { contrast, textOn } from '@/lib/color'
import type { OpenEventDto } from '@/modules/events/view'
import { ACCEPT, AddSheet } from './add-sheet'
import { Arrival, markArrived, useGreeting } from './arrival'
import { Hero } from './hero'
import { KIND_LABEL } from '@/modules/events/look'
import { PhotoGrid } from './photo-grid'
import { Moments } from './moments'
import { ContributorsRow, firstName } from './people'
import { useContributors, usePhoto, usePhotos, useRefreshPhotos, useTrending } from './queries'
import { setAddress, useAddress } from './use-address'
import { UploadBar } from './upload-bar'
import { useLive } from './use-live'
import { defaultView, Views } from './views'

const shortDate = (iso: string) => new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(`${iso}T00:00:00Z`))

const EMPTY: Record<string, string> = {
  hearted: 'Nothing loved yet. Open a photo and tap Love it.',
  featured: 'The host hasn’t featured any photos yet.',
  mine: 'You haven’t added any photos yet.',
}

function emptyText(view: string, canUpload: boolean): string {
  if (view in EMPTY) return EMPTY[view]!
  if (view !== 'all') return 'No photos here yet.'
  return canUpload ? 'Be the first to add a photo.' : 'No photos were added.'
}

export function Gallery({ event }: { event: OpenEventDto }) {
  const { code } = event
  const { view, order, photo: openId } = useAddress(defaultView(event))
  const byMoment = view === 'moments'
  const { data: trending = [] } = useTrending(code)
  const { data: people = [] } = useContributors(code)
  const photos = usePhotos(code, view, order, !byMoment)
  const refresh = useRefreshPhotos(code)
  const live = useLive({ event, view, order })
  const [files, setFiles] = useState<File[] | null>(null)
  const [sending, setSending] = useState(false)
  const [celebrate, setCelebrate] = useState(false)
  const greet = useGreeting(event)
  const [name, setName] = useState('')
  const picker = useRef<HTMLInputElement>(null)
  const list = useMemo(() => photos.data?.pages.flatMap((p) => p.items) ?? [], [photos.data])
  const at = openId ? list.findIndex((p) => p.id === openId) : -1
  const elsewhere = usePhoto(code, openId, list[at])
  const open = list[at] ?? elsewhere.data ?? undefined

  const { fetchNextPage, hasNextPage, isFetchingNextPage } = photos
  const loadMore = useCallback(() => {
    if (hasNextPage && !isFetchingNextPage) void fetchNextPage()
  }, [fetchNextPage, hasNextPage, isFetchingNextPage])

  // Photos that were waiting for the PIN, the new link or the host can go on.
  useEffect(() => {
    getQueue().resumeAccess(event.id, code)
  }, [event.id, code])
  useEffect(() => {
    if (event.canUpload) getQueue().reopen(event.id)
  }, [event.id, event.canUpload])

  // Opening a photo adds one step to the history; moving between photos doesn't.
  const pushed = useRef(false)
  const openPhoto = (id: string) => {
    pushed.current = true
    setAddress({ photo: id }, 'push')
  }
  const closePhoto = () => {
    if (pushed.current) window.history.back()
    else setAddress({ photo: null })
    pushed.current = false
  }
  // Taken down while it was open here.
  const vanished = openId !== null && !open && !elsewhere.isPending && photos.data !== undefined
  useEffect(() => {
    if (vanished) setAddress({ photo: null })
  }, [vanished])
  const lastOpen = useRef<string | null>(null)
  useEffect(() => {
    if (!openId && lastOpen.current) {
      document.querySelector<HTMLElement>(`[data-photo="${CSS.escape(lastOpen.current)}"]`)?.focus({ preventScroll: true })
    }
    lastOpen.current = openId
  }, [openId])

  useEffect(() => {
    if (open && at >= list.length - 3) loadMore()
  }, [open, at, list.length, loadMore])

  const choose = () => picker.current?.click()
  const cta = contrast(event.accent, '#efebe4') >= 3 ? event.accent : '#1f3b2d'
  const input = event.canUpload && (
    <input
      ref={picker}
      type="file"
      aria-label="Choose photos"
      tabIndex={-1}
      className="sr-only"
      accept={ACCEPT}
      multiple
      onChange={(e) => {
        const chosen = [...(e.target.files ?? [])]
        e.target.value = '' // so the same photo can be picked again
        if (!chosen.length) return
        markArrived(event.id)
        setFiles((all) => [...(all ?? []), ...chosen])
      }}
    />
  )
  const sheet = files && (
    <AddSheet
      event={event}
      files={files}
      name={name.trim()}
      onMore={(more) => setFiles((all) => [...(all ?? []), ...more])}
      onClose={() => setFiles(null)}
      onSent={() => {
        setFiles(null)
        setCelebrate(true)
      }}
    />
  )

  if (greet) {
    return (
      <>
        <Arrival
          event={event}
          name={name}
          onName={setName}
          onChoose={choose}
          onLook={() => markArrived(event.id)}
        />
        {input}
        {sheet}
      </>
    )
  }

  const { photos: count, guests } = event.stats
  const sender = open && people.find((p) => p.id === open.uploaderId)
  const senderLink =
    sender && sender.count > 1 && view !== `guest:${sender.id}`
      ? {
          label: `${firstName(sender.name)}’s ${sender.count} photos`,
          onShow: () => {
            pushed.current = false
            setAddress({ photo: null, view: `guest:${sender.id}` })
          },
        }
      : undefined
  return (
    <>
      <Hero
        name={event.name}
        coverUrl={event.coverUrl}
        accent={event.accent}
        live={!event.frozen}
        meta={event.kind === 'other' ? shortDate(event.eventDate) : `${KIND_LABEL[event.kind]} · ${shortDate(event.eventDate)}`}
        titleStyle={event.titleStyle}
        footnote={count > 0 ? `${plural(count, 'photo')} from ${plural(guests, 'guest')}` : undefined}
      />
      {event.welcome && <p className="mx-auto max-w-6xl px-5 pt-4 text-[15px] whitespace-pre-line text-ink-soft">{event.welcome}</p>}
      <ContributorsRow people={people} current={view.startsWith('guest:') ? view.slice(6) : null} />
      <Views event={event} trending={trending} people={people} />
      {/* Room for the upload card and the button, so the last photos can scroll clear of them. */}
      <main className="pb-48">
        {event.frozen && (
          <p role="status" className="mx-4 mb-3 rounded-card bg-sheet px-4 py-3 text-center text-[15px] font-semibold">
            Uploads are closed. You can still look through the photos.
          </p>
        )}
        {!event.frozen && event.full && (
          <p role="status" className="mx-4 mb-3 rounded-card bg-sheet px-4 py-3 text-center text-[15px] font-semibold">
            This album is full.
          </p>
        )}
        {byMoment && <Moments code={code} onOpen={openPhoto} onStale={refresh} empty={emptyText('all', event.canUpload)} />}
        {!byMoment && photos.error && (
          <div className="mx-auto grid max-w-md gap-3 p-6">
            <Notice tone="danger">{photos.error.message}</Notice>
            <Button variant="secondary" onClick={() => photos.refetch()}>
              Try again
            </Button>
          </div>
        )}
        {!byMoment && photos.isPending && (
          <p role="status" className="p-8 text-center text-ink-soft">
            Loading photos…
          </p>
        )}
        {!byMoment && photos.data && list.length === 0 && (
          <p className="px-6 py-16 text-center font-display text-2xl font-extrabold text-balance">{emptyText(view, event.canUpload)}</p>
        )}
        {!byMoment && <PhotoGrid photos={list} hasMore={hasNextPage} loadMore={loadMore} onOpen={openPhoto} onStale={refresh} arrived={live.arrived} />}
        {isFetchingNextPage && (
          <p role="status" className="p-4 text-center text-ink-soft">
            Loading more…
          </p>
        )}
      </main>
      {live.held > 0 && (
        <div className="pointer-events-none fixed inset-x-0 top-20 z-20 grid justify-items-center">
          <button type="button" className="pointer-events-auto min-h-11 rounded-full bg-clay px-6 font-display font-bold text-white shadow-chip" onClick={live.showHeld}>
            {plural(live.held, 'new photo')}
          </button>
        </div>
      )}
      <div className="pointer-events-none fixed inset-x-0 bottom-0 z-20 grid justify-items-center gap-3 bg-[linear-gradient(to_bottom,rgb(239_235_228/0),var(--color-paper)_50%)] px-4 pt-10 pb-[max(1.75rem,env(safe-area-inset-bottom))]">
        <UploadBar
          event={event}
          open={sending}
          onOpen={setSending}
          celebrate={celebrate}
          onCelebrated={() => setCelebrate(false)}
          onAddMore={choose}
        />
        {event.canUpload && (
          <button
            type="button"
            className="pointer-events-auto inline-flex min-h-14 w-full max-w-xl items-center justify-center gap-2.5 rounded-control px-8 font-display text-[17px] font-extrabold shadow-cta"
            style={{ background: cta, color: textOn(cta) }}
            onClick={choose}
          >
            <span aria-hidden className="text-xl leading-none">+</span>
            Add your photos
          </button>
        )}
      </div>
      {input}
      {sheet}
      {open && (
        <Viewer
          event={event}
          photo={open}
          index={at}
          loaded={list.length}
          previous={list[at - 1]?.id ?? null}
          next={at >= 0 ? (list[at + 1]?.id ?? null) : null}
          onMove={(id) => setAddress({ photo: id })}
          onClose={closePhoto}
          onStale={refresh}
          sender={senderLink}
        />
      )}
    </>
  )
}
