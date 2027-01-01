'use client'

import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useId, useRef } from 'react'
import { plural } from '@/features/host/format'
import { Button } from '@/features/ui/button'
import { cx } from '@/features/ui/cx'
import type { QueueItem } from '@/features/upload-queue/types'
import { getQueue, useQueueItems } from '@/features/upload-queue/use-queue'
import { errorMessage, isErrorCode } from '@/lib/error-text'
import { api } from '@/lib/api'
import type { OpenEventDto } from '@/modules/events/view'
import { qk } from './cache'
import { fileFor, LocalImage, possessive } from './local-files'
import { eventApi, type EventDto } from './queries'

function stateText(i: QueueItem): string {
  switch (i.state) {
    case 'waiting':
      return 'Waiting'
    case 'uploading':
      return `Uploading ${Math.round(i.progress * 100)}%`
    case 'offline':
      return 'No signal, will retry'
    case 'added':
      return i.reason === 'already_added' ? 'Already added' : 'Added'
    case 'waiting_for_host':
      return 'Waiting for host'
    case 'closed':
      return 'The host closed uploads'
    case 'needs_access':
      return 'Paused: enter the PIN, or open the new link from the host'
    case 'failed':
      if (i.reason === 'unreadable') return "Failed: this phone couldn't open the photo. If it's kept online, open it in your photos app first, then choose it again."
      if (i.reason === 'lost') return 'Failed: this browser no longer has the photo. Please choose it again.'
      return `Failed: ${isErrorCode(i.reason) ? errorMessage(i.reason) : 'Something went wrong. Please try again.'}`
  }
}

/** The short status on the right of a row. */
function shortState(i: QueueItem): { text: string; tone: string } {
  switch (i.state) {
    case 'added':
      return { text: i.reason === 'already_added' ? 'Already added' : 'Added', tone: 'text-pine' }
    case 'uploading':
      return { text: `${Math.round(i.progress * 100)}%`, tone: 'text-clay-ink' }
    case 'offline':
      return { text: 'Waiting for signal', tone: 'text-ink-soft' }
    case 'failed':
      return { text: 'Failed', tone: 'text-danger' }
    case 'needs_access':
      return { text: 'Paused', tone: 'text-ink-soft' }
    default:
      return { text: stateText(i), tone: 'text-ink-soft' }
  }
}

const CAN_RETRY = (i: QueueItem) => i.state === 'failed' && !['removed_by_host', 'too_large', 'bad_type', 'lost', 'unreadable', 'conflict'].includes(i.reason ?? '')
const isDone = (i: QueueItem) => i.settled || i.state === 'added'

export function queueSummary(items: readonly QueueItem[]): string {
  const left = items.filter((i) => !i.settled && i.state !== 'added' && i.state !== 'failed')
  const failed = items.filter((i) => i.state === 'failed').length
  const waiting = items.filter((i) => i.state === 'waiting_for_host').length
  const added = items.filter((i) => i.state === 'added').length
  if (left.length) {
    if (left.every((i) => i.state === 'offline')) return 'No signal, will retry'
    if (left.every((i) => i.state === 'closed')) return 'The host closed uploads'
    if (left.every((i) => i.state === 'needs_access')) return `${plural(left.length, 'photo')} paused. Enter the PIN, or open the new link from the host.`
    return `Uploading ${items.length - left.length + 1} of ${items.length}`
  }
  const parts = [
    added ? `${plural(added, 'photo')} added` : '',
    waiting ? `${plural(waiting, 'photo')} waiting for host` : '',
    failed ? `${plural(failed, 'photo')} failed` : '',
  ]
  return parts.filter(Boolean).join(', ')
}

function helperText(items: readonly QueueItem[], done: boolean): string {
  const left = items.filter((i) => !isDone(i) && i.state !== 'failed')
  if (left.some((i) => i.state === 'offline')) return 'The signal’s weak here. That’s fine: we’ll keep going in the background and finish when it’s back.'
  if (done || !left.length) return queueSummary(items)
  if (left.every((i) => i.state === 'needs_access' || i.state === 'closed')) return queueSummary(items)
  return 'You can keep browsing. They’ll keep sending in the background.'
}

function Thumb({ item, className }: { item: QueueItem; className: string }) {
  return <LocalImage file={fileFor(item)} className={className} />
}

type Props = {
  event: OpenEventDto
  /** The full list is showing. */
  open: boolean
  onOpen: (open: boolean) => void
  /** Say thank you once the photos this guest just sent are in. */
  celebrate: boolean
  onCelebrated: () => void
  onAddMore: () => void
}

/** Progress, small enough to keep browsing, and the whole list when asked. */
export function UploadBar({ event, open, onOpen, celebrate, onCelebrated, onAddMore }: Props) {
  const { id: eventId, code } = event
  const client = useQueryClient()
  const items = useQueueItems().filter((i) => i.eventId === eventId)
  const paused = items.some((i) => i.state === 'needs_access')
  const failed = items.some((i) => i.state === 'failed')
  const closed = items.some((i) => i.state === 'closed')

  // Find out what changed. If the event turns out to be open to us after all,
  // the refusal was an old answer arriving late, and the photos go on.
  useEffect(() => {
    if (!paused && !closed) return
    let stopped = false
    const ask = async () => {
      const event = await client.fetchQuery({ queryKey: qk.event(code), queryFn: () => api<EventDto>(eventApi(code)), staleTime: 0 }).catch(() => null)
      if (stopped || !event || event.pinRequired) return
      if (paused) getQueue().resumeAccess(event.id, code)
      if (closed && event.canUpload) getQueue().reopen(event.id)
    }
    void ask()
    const again = setInterval(ask, 10_000)
    return () => {
      stopped = true
      clearInterval(again)
    }
  }, [paused, closed, client, code])

  if (!items.length) return null
  const done = items.every(isDone)
  const finished = items.filter(isDone).length
  const progress = items.reduce((sum, i) => sum + (isDone(i) ? 1 : i.progress), 0) / items.length
  const unsafe = !done && items.some((i) => !i.persisted && !i.settled && i.state !== 'failed')

  const front = items.find((i) => !isDone(i)) ?? items[0]!
  return (
    <>
      <section aria-label="Your uploads" className="pointer-events-auto w-full max-w-xl overflow-hidden rounded-2xl bg-sheet text-ink shadow-float">
        {!done && <progress className="sr-only" aria-label="Upload progress" value={progress} max={1} />}
        <div className="flex items-center gap-3 py-2.5 pr-2 pl-2.5">
          {done && !failed ? (
            <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-xl bg-pine font-bold text-paper">
              ✓
            </span>
          ) : (
            <Thumb item={front} className="size-10 shrink-0 rounded-xl" />
          )}
          <p role="status" className="min-w-0 flex-1 text-sm font-semibold">
            {queueSummary(items)}
          </p>
          <div className="flex shrink-0">
            <Button variant="quiet" size="sm" aria-expanded={open} onClick={() => onOpen(true)}>
              Details
            </Button>
            {done && (
              <Button variant="quiet" size="sm" onClick={() => getQueue().clearFinished()}>
                Done
              </Button>
            )}
          </div>
        </div>
        {!done && (
          <div aria-hidden className="mx-3 mb-3 h-1 overflow-hidden rounded-full bg-line-soft">
            <div className="h-full origin-left rounded-full bg-clay transition-transform" style={{ transform: `scaleX(${progress})` }} />
          </div>
        )}
        {unsafe && <p className="px-4 pb-3 text-sm font-semibold text-danger">Don&apos;t close this page. Your phone is too full to keep these photos safe until they finish.</p>}
      </section>
      {open && <Sending items={items} done={done} finished={finished} unsafe={unsafe} onClose={() => onOpen(false)} />}
      {celebrate && done && !failed && (
        <Thanks
          event={event}
          items={items}
          onBack={onCelebrated}
          onMore={() => {
            getQueue().clearFinished()
            onCelebrated()
            onAddMore()
          }}
        />
      )}
    </>
  )
}

type SendingProps = { items: QueueItem[]; done: boolean; finished: number; unsafe: boolean; onClose: () => void }

function Sending({ items, done, finished, unsafe, onClose }: SendingProps) {
  const ref = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  useEffect(() => {
    const el = ref.current
    if (el && !el.open) el.showModal()
  }, [])
  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
      onClick={(e) => e.target === ref.current && onClose()}
      className="pointer-events-auto fixed inset-x-0 top-auto bottom-0 m-0 mx-auto max-h-[85dvh] w-full max-w-xl overflow-y-auto rounded-t-sheet bg-sheet px-5 pt-3 pb-[max(1.75rem,env(safe-area-inset-bottom))] text-ink backdrop:bg-ink/55 sm:bottom-4 sm:rounded-sheet"
    >
      <span aria-hidden className="mx-auto mb-4 block h-1 w-10 rounded-full bg-line" />
      <div className="flex items-baseline justify-between gap-3">
        <h2 id={titleId} className="text-2xl font-extrabold">
          {done ? 'Your photos' : 'Sending your photos'}
        </h2>
        <span className="shrink-0 font-display text-sm font-bold text-ink-soft">
          {finished} of {items.length}
        </span>
      </div>
      <p className="mt-1.5 text-[13px] text-ink-soft">{helperText(items, done)}</p>
      {unsafe && <p className="mt-2 text-sm font-semibold text-danger">Don&apos;t close this page. Your phone is too full to keep these photos safe until they finish.</p>}
      <ul className="mt-4 grid gap-3.5">
        {items.map((i) => {
          const short = shortState(i)
          const bar = i.state === 'added' ? 1 : i.state === 'uploading' ? i.progress : 0
          const stuck = !i.settled && ['failed', 'needs_access', 'closed', 'offline', 'waiting'].includes(i.state)
          return (
            <li key={i.clientId} className="flex items-start gap-3">
              <Thumb item={i} className="size-12 shrink-0 rounded-xl" />
              <div className="grid min-w-0 flex-1 gap-1.5 pt-1">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="truncate text-sm font-semibold">{i.fileName}</span>
                  <span className={cx('shrink-0 font-display text-xs font-bold', short.tone)}>{short.text}</span>
                </div>
                <span aria-hidden className="block h-1 overflow-hidden rounded-full bg-line-soft">
                  <span
                    className={cx('block h-full origin-left rounded-full transition-transform', i.state === 'added' ? 'bg-pine' : 'bg-clay')}
                    style={{ transform: `scaleX(${bar})` }}
                  />
                </span>
                {i.state === 'failed' && <span className="text-[13px] text-danger">{stateText(i)}</span>}
                {stuck && (
                  <span className="-ml-4 flex">
                    {CAN_RETRY(i) && (
                      <Button variant="quiet" size="sm" aria-label={`Try ${i.fileName} again`} onClick={() => getQueue().retry(i.clientId)}>
                        Try again
                      </Button>
                    )}
                    <Button variant="quiet" size="sm" className="!text-ink-soft" aria-label={`Remove ${i.fileName}`} onClick={() => void getQueue().remove(i.clientId)}>
                      Remove
                    </Button>
                  </span>
                )}
              </div>
            </li>
          )
        })}
      </ul>
      <Button variant="secondary" className="mt-6 w-full !bg-paper hover:!bg-pine-wash" onClick={onClose}>
        Keep browsing the album
      </Button>
    </dialog>
  )
}

const TILT = ['-rotate-9 -translate-x-[4.5rem]', 'rotate-7 translate-x-[4.5rem]', '-rotate-2']

function Thanks({ event, items, onBack, onMore }: { event: OpenEventDto; items: QueueItem[]; onBack: () => void; onMore: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  useEffect(() => {
    const el = ref.current
    if (el && !el.open) el.showModal()
  }, [])
  const kept = items.filter((i) => i.state === 'added' || i.state === 'waiting_for_host')
  // Photos report they're held only after processing, so the album's setting decides the words until then.
  const held = event.features.approval || kept.some((i) => i.state === 'waiting_for_host')
  const name = event.me.name.trim()
  const count = kept.length === 1 ? 'Your photo is' : `All ${kept.length} photos are`
  // The last one picked lands on top, straight.
  const cards = kept.slice(0, 3)
  const tilt = cards.length === 1 ? [TILT[2]] : cards.length === 2 ? [TILT[0], TILT[1]] : TILT
  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault()
        onBack()
      }}
      className="pointer-events-auto m-0 size-full max-h-none max-w-none bg-pine text-paper"
    >
      <div className="mx-auto flex min-h-dvh max-w-md flex-col px-5 pt-14 pb-[max(1.75rem,env(safe-area-inset-bottom))]">
        <div aria-hidden className="relative mx-auto mb-12 grid h-[230px] w-full max-w-[340px] place-items-center">
          {cards.map((item, n) => (
            <span key={item.clientId} className={cx('absolute h-[210px] w-[160px] overflow-hidden rounded-[22px] border-[6px] border-white bg-pine-wash shadow-float', tilt[n])}>
              <Thumb item={item} className="size-full" />
            </span>
          ))}
          <span className="absolute -bottom-6 left-1/2 grid size-14 -translate-x-1/2 place-items-center rounded-full bg-clay text-2xl font-bold text-white ring-6 ring-pine">
            ✓
          </span>
        </div>
        <h2 id={titleId} className="text-center text-[42px] font-extrabold">
          {name ? `Thank you, ${name}.` : 'Thank you.'}
        </h2>
        <p className="mx-auto mt-3 max-w-xs text-center text-[15px] text-mist">
          {count} in {possessive(event.name)} album. {held ? 'They’ll appear once the host approves them.' : 'They can see them now.'}
        </p>
        <div className="mt-auto grid gap-3 pt-10">
          <Button variant="secondary" className="!bg-paper !text-ink hover:!bg-white" onClick={onBack}>
            Back to the album
          </Button>
          {event.canUpload && (
            <Button variant="secondary" className="!bg-transparent !text-paper ring-1 ring-paper/40 ring-inset hover:!bg-white/10" onClick={onMore}>
              Add more photos
            </Button>
          )}
        </div>
      </div>
    </dialog>
  )
}
