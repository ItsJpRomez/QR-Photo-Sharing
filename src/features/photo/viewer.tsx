'use client'

import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import { patchPhotos } from '@/features/gallery/cache'
import { eventApi } from '@/features/gallery/queries'
import { tileLabel } from '@/features/gallery/photo-grid'
import { cx } from '@/features/ui/cx'
import { ConfirmDialog } from '@/features/ui/dialog'
import { api } from '@/lib/api'
import type { OpenEventDto } from '@/modules/events/view'
import type { PhotoDto } from '@/modules/photos/query'
import { Comments } from './comments'
import { Avatar } from '@/features/gallery/people'
import { useHeart } from './heart'
import { HostTools } from './host-tools'
import { PhotoImage } from './photo-image'

type Props = {
  event: OpenEventDto
  photo: PhotoDto
  /** Where it sits in the list on screen, or -1. */
  index?: number
  loaded?: number
  previous: string | null
  next: string | null
  onMove: (id: string) => void
  onClose: () => void
  onStale: (id: string) => void
  /** A way to see everything this photo's sender added, when the list on screen can show it. */
  sender?: { label: string; onShow: () => void }
}

const SWIPE_PX = 60
const round =
  'grid size-11 shrink-0 place-items-center rounded-full bg-white/90 text-ink shadow-chip backdrop-blur-sm hover:bg-white disabled:opacity-40'
const tool =
  'inline-flex min-h-11 items-center justify-center rounded-full bg-sheet px-4 font-display text-sm font-bold text-ink hover:bg-pine-wash disabled:opacity-50'
const timeOf = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' })

/** "original, 12 MP": the full photo is kept, however small the copy on screen. */
const sizeText = (p: PhotoDto) => (p.width && p.height ? `original, ${Math.max(1, Math.round((p.width * p.height) / 1e6))} MP` : null)

export function Viewer({ event, photo, index = -1, loaded = 0, previous, next, onMove, onClose, onStale, sender }: Props) {
  const ref = useRef<HTMLDialogElement>(null)
  const client = useQueryClient()
  const [drag, setDrag] = useState<{ from: number; by: number } | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [talking, setTalking] = useState(false)
  const [whole, setWhole] = useState(false)
  const heart = useHeart(event.code, photo)

  useEffect(() => {
    const el = ref.current
    if (el && !el.open) {
      el.showModal()
      el.focus() // the dialog itself, so no button looks pressed
    }
    document.documentElement.style.overflow = 'hidden'
    return () => {
      document.documentElement.style.overflow = ''
    }
  }, [])

  const download = useMutation({
    mutationFn: async (original: boolean) => {
      const path = eventApi(event.code, `/photos/${photo.id}/download${original ? '?original=1' : ''}`)
      for (let tries = 0; tries < 60; tries++) {
        const { url } = await api<{ url: string | null }>(path)
        if (url) return url
        await new Promise((r) => setTimeout(r, 1000)) // the copy is being made
      }
      throw new Error('This is taking longer than usual. Please try again in a minute.')
    },
    onSuccess: (url) => window.location.assign(url),
  })
  const remove = useMutation({
    mutationFn: () => api(eventApi(event.code, `/photos/${photo.id}`), { method: 'DELETE' }),
    onSuccess: () => {
      patchPhotos(client, event.code, { items: [], gone: [photo.id] })
      onClose()
    },
    onSettled: () => setDeleting(false),
  })

  const release = () => {
    const by = drag?.by ?? 0
    if (by <= -SWIPE_PX && next) onMove(next)
    else if (by >= SWIPE_PX && previous) onMove(previous)
    else if (drag && Math.abs(by) < 6) setWhole((w) => !w) // a tap
    setDrag(null)
  }
  const album = event.albums.find((a) => a.id === photo.albumId)
  const problem = download.error ?? remove.error ?? heart.error
  const mayReact = event.me.kind === 'host' || !event.frozen
  const isHost = event.me.kind === 'host'
  const loved = photo.hearted ?? false
  const when = photo.takenAt ?? photo.publishedAt
  const place = index >= 0 && loaded > 0 ? `${index + 1} of ${loaded}` : null
  const showHearts = event.features.hearts && photo.heartCount !== undefined

  return (
    <dialog
      ref={ref}
      aria-label={tileLabel(photo)}
      onCancel={(e) => {
        if (e.target !== ref.current) return
        e.preventDefault()
        onClose()
      }}
      onKeyDown={(e) => {
        if (deleting || (e.target as HTMLElement).closest('input, textarea, select')) return
        if (e.key === 'ArrowLeft' && previous) onMove(previous)
        if (e.key === 'ArrowRight' && next) onMove(next)
      }}
      tabIndex={-1}
      className="m-0 size-full max-h-none max-w-none overflow-y-auto bg-paper text-ink outline-none"
    >
      <div className="mx-auto flex min-h-dvh max-w-3xl flex-col">
        <div className={cx('relative shrink-0 overflow-hidden rounded-b-[34px] bg-ink', talking ? 'h-[45dvh]' : 'h-[min(560px,68dvh)]')}>
          <div
            data-testid="stage"
            className="size-full touch-pan-y touch-pinch-zoom select-none"
            onPointerDown={(e) => e.isPrimary && setDrag({ from: e.clientX, by: 0 })}
            onPointerMove={(e) => drag && e.isPrimary && setDrag({ ...drag, by: e.clientX - drag.from })}
            onPointerUp={release}
            onPointerCancel={() => setDrag(null)}
            onPointerLeave={(e) => e.pointerType === 'mouse' && setDrag(null)}
          >
            <div className="size-full" style={{ transform: drag ? `translateX(${drag.by}px)` : undefined }}>
              <PhotoImage
                key={photo.id}
                photo={photo}
                size="display"
                fit={whole ? 'contain' : 'cover'}
                onStale={onStale}
                className="size-full bg-center bg-no-repeat"
              />
            </div>
          </div>
          <div className="pointer-events-none absolute inset-x-0 top-0 flex items-center justify-between gap-2 p-4">
            <button type="button" aria-label="Close" className={cx(round, 'pointer-events-auto')} onClick={onClose}>
              <svg aria-hidden viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
                <path d="M6 6l12 12M18 6 6 18" />
              </svg>
            </button>
            {(album || place) && (
              <span className="truncate rounded-full bg-white/90 px-3.5 py-1.5 font-display text-xs font-bold text-ink shadow-chip backdrop-blur-sm">
                {[album?.name, place].filter(Boolean).join(' · ')}
              </span>
            )}
            <span className="size-11 shrink-0" />
          </div>
          <div className="absolute right-4 bottom-4 flex gap-2">
            <button type="button" aria-label="Previous photo" disabled={!previous} onClick={() => previous && onMove(previous)} className={round}>
              <svg aria-hidden viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M15 5l-7 7 7 7" />
              </svg>
            </button>
            <button type="button" aria-label="Next photo" disabled={!next} onClick={() => next && onMove(next)} className={round}>
              <svg aria-hidden viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M9 5l7 7-7 7" />
              </svg>
            </button>
          </div>
          {showHearts && (
            <span data-testid="hearts" className="pointer-events-none absolute bottom-4 left-4 inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1.5 font-display text-sm font-bold text-ink shadow-chip">
              <span aria-hidden>♥</span>
              <span className="sr-only">Hearts:</span> {photo.heartCount}
            </span>
          )}
        </div>

        <div className="grid gap-4 px-5 pt-5 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
          {problem && (
            <p role="alert" className="rounded-field bg-danger px-4 py-3 text-white">
              {problem.message}
            </p>
          )}
          <div className="flex items-center gap-3">
            <Avatar id={photo.uploaderId} name={photo.uploader} className="size-11 text-sm" />
            <div className="min-w-0 flex-1">
              <bdi className="block truncate font-display text-base font-bold">{photo.uploader}</bdi>
              <p className="text-[13px] text-ink-soft">
                {[when && timeOf.format(new Date(when)), sizeText(photo), ...photo.tags.map((t) => `#${t}`)].filter(Boolean).join(' · ')}
              </p>
            </div>
            {sender && (
              <button type="button" onClick={sender.onShow} className="min-h-11 shrink-0 rounded-control px-1 font-display text-sm font-bold text-clay-ink hover:underline">
                {sender.label}
              </button>
            )}
          </div>
          {(showHearts || photo.canDownload) && (
            <div className="grid auto-cols-fr grid-flow-col gap-2.5">
              {showHearts && (
                <button
                  type="button"
                  aria-pressed={loved}
                  disabled={!mayReact}
                  onClick={() => heart.mutate(!loved)}
                  className="inline-flex min-h-14 items-center justify-center gap-2 rounded-control bg-clay px-4 font-display text-[17px] font-extrabold text-white shadow-[0_14px_24px_-12px_rgb(180_85_47/0.7)] hover:bg-[#9c4626] disabled:opacity-50"
                >
                  <span aria-hidden>♥</span> {loved ? 'Loved' : 'Love it'}
                </button>
              )}
              {photo.canDownload && (
                <button
                  type="button"
                  disabled={download.isPending}
                  onClick={() => download.mutate(isHost)}
                  className="inline-flex min-h-14 items-center justify-center rounded-control bg-sheet px-4 font-display text-[17px] font-extrabold text-ink hover:bg-pine-wash disabled:opacity-60"
                >
                  {download.isPending ? 'Getting it ready…' : isHost ? 'Save original' : 'Save photo'}
                </button>
              )}
            </div>
          )}
          {(event.features.comments || isHost || photo.canDelete) && (
            <div className="flex flex-wrap gap-2">
              {event.features.comments && (
                <button type="button" className={tool} aria-expanded={talking} onClick={() => setTalking(!talking)}>
                  Comments ({photo.commentCount ?? 0})
                </button>
              )}
              {isHost && <HostTools event={event} photo={photo} className={tool} />}
              {photo.canDelete && (
                <button type="button" className={cx(tool, '!text-danger')} onClick={() => setDeleting(true)}>
                  Delete
                </button>
              )}
            </div>
          )}
        </div>
        {talking && event.features.comments && <Comments key={photo.id} event={event} photoId={photo.id} />}
      </div>
      <ConfirmDialog
        open={deleting}
        title="Delete this photo?"
        confirm="Delete photo"
        busy={remove.isPending}
        onClose={() => setDeleting(false)}
        onConfirm={() => remove.mutate()}
      >
        <p>It leaves the album for everyone. This can&apos;t be undone.</p>
        {event.me.kind === 'guest' && (
          <p className="text-sm text-ink-soft">
            You can delete your photos only from this browser. If you clear your browser data, ask the host to delete them.
          </p>
        )}
      </ConfirmDialog>
    </dialog>
  )
}
