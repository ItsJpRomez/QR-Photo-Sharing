'use client'

import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { plural } from '@/features/host/format'
import { Button } from '@/features/ui/button'
import { Chip } from '@/features/ui/chip'
import { cx } from '@/features/ui/cx'
import { Field, Input } from '@/features/ui/field'
import { getQueue } from '@/features/upload-queue/use-queue'
import { parseTags } from '@/modules/events/tag-text'
import type { OpenEventDto } from '@/modules/events/view'
import { qk } from './cache'
import { LocalImage, rememberFiles } from './local-files'
import type { EventDto } from './queries'

// HEIC is named so iPhones hand over the original instead of a converted copy.
export const ACCEPT = 'image/jpeg,image/png,image/webp,image/heic,image/heif,image/avif'

function Preview({ file, on, onToggle }: { file: File; on: boolean; onToggle: () => void }) {
  const [broken, setBroken] = useState(false)
  return (
    <button
      type="button"
      aria-pressed={on}
      aria-label={file.name}
      onClick={onToggle}
      className="relative block aspect-square overflow-hidden rounded-[14px] bg-pine-wash"
    >
      {!broken ? (
        <LocalImage file={file} className={cx('size-full transition-opacity', !on && 'opacity-50')} onError={() => setBroken(true)} />
      ) : (
        <span className={cx('grid size-full place-items-center p-1 text-center text-xs', !on && 'opacity-50')}>{file.name}</span>
      )}
      <span
        aria-hidden
        className={cx(
          'absolute top-2 right-2 grid size-6 place-items-center rounded-full text-sm font-bold',
          on ? 'bg-clay text-white' : 'ring-2 ring-white ring-inset',
        )}
      >
        {on && '✓'}
      </span>
    </button>
  )
}

/** A file input dressed as something else, so the phone's own picker opens. */
export function PickFiles({ label, onFiles, className, children }: { label: string; onFiles: (f: File[]) => void; className?: string; children: React.ReactNode }) {
  const id = useId()
  return (
    <>
      <input
        id={id}
        type="file"
        aria-label={label}
        className="peer sr-only"
        accept={ACCEPT}
        multiple
        onChange={(e) => {
          const files = [...(e.target.files ?? [])]
          e.target.value = '' // so the same photo can be picked again
          if (files.length) onFiles(files)
        }}
      />
      <label htmlFor={id} className={cx(className, 'peer-focus-visible:outline-3 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-pine')}>
        {children}
      </label>
    </>
  )
}

type Props = {
  event: OpenEventDto
  files: File[]
  /** Given on the welcome screen. */
  name: string
  onMore: (files: File[]) => void
  onClose: () => void
  onSent: () => void
}

/** Check what's going in, then send it. */
export function AddSheet({ event, files, name: given, onMore, onClose, onSent }: Props) {
  const ref = useRef<HTMLDialogElement>(null)
  const client = useQueryClient()
  const [left, setLeft] = useState<ReadonlySet<File>>(new Set())
  const [albumId, setAlbumId] = useState('')
  const [picked, setPicked] = useState<string[]>([])
  const [more, setMore] = useState('')
  const [name, setName] = useState(given || event.me.name)
  const [busy, setBusy] = useState(false)
  const [saved, setSaved] = useState(0)
  const titleId = useId()
  const askName = !given && !event.me.name

  useEffect(() => {
    const el = ref.current
    if (el && !el.open) el.showModal()
  }, [])

  const chosen = files.filter((f) => !left.has(f))
  const tags = useMemo(() => parseTags([...picked, ...more.split(/[\s,]+/)]).map((t) => t.display), [picked, more])

  async function upload() {
    setBusy(true)
    void navigator.storage?.persist?.().catch(() => {})
    rememberFiles(chosen)
    const who = name.trim()
    await getQueue().add(chosen, { eventId: event.id, code: event.code }, { albumId: albumId || null, tags, name: who || undefined }, setSaved)
    if (who) {
      client.setQueryData<EventDto>(qk.event(event.code), (e) => (e && !e.pinRequired ? { ...e, me: { ...e.me, name: who } } : e))
    }
    onSent()
  }

  const toggle = (f: File) =>
    setLeft((all) => {
      const next = new Set(all)
      if (!next.delete(f)) next.add(f)
      return next
    })

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault()
        if (!busy) onClose()
      }}
      className="fixed inset-0 m-0 mx-auto size-full max-h-none max-w-xl overflow-y-auto bg-paper text-ink backdrop:bg-ink/60 sm:inset-y-4 sm:h-[calc(100%-2rem)] sm:rounded-sheet"
    >
      <form
        className="flex min-h-full flex-col"
        onSubmit={(e) => {
          e.preventDefault()
          void upload()
        }}
      >
        <div className="flex items-center justify-between gap-4 px-3 pt-3">
          <Button variant="quiet" size="sm" className="!text-ink-soft hover:!bg-pine-wash" disabled={busy} onClick={onClose}>
            Cancel
          </Button>
          <PickFiles label="Choose more" onFiles={onMore} className="inline-flex min-h-11 items-center rounded-control px-4 font-display text-sm font-bold text-clay-ink hover:bg-clay-wash">
            Choose more
          </PickFiles>
        </div>
        <div className="grid gap-1.5 px-5 pt-3 pb-5">
          <h2 id={titleId} className="text-[32px] font-extrabold">
            Add {plural(chosen.length, 'photo')}
          </h2>
          <p className="text-[15px] text-ink-soft">Tap any you&rsquo;d rather keep to yourself.</p>
        </div>
        <div className="grid grid-cols-3 gap-1 px-4">
          {files.map((f, i) => (
            <Preview key={`${f.name}-${f.lastModified}-${i}`} file={f} on={!left.has(f)} onToggle={() => toggle(f)} />
          ))}
        </div>
        <div className="grid gap-6 px-5 pt-6 pb-32">
          {event.albums.length > 0 && (
            <div role="group" aria-labelledby={`${titleId}-moment`} className="grid gap-2.5">
              <p id={`${titleId}-moment`} className="font-display text-[13px] font-bold">
                Add to a moment <span className="font-sans font-normal text-ink-soft">(optional)</span>
              </p>
              <div className="flex flex-wrap gap-2">
                {event.albums.map((a) => (
                  <Chip key={a.id} tone="pine" on={albumId === a.id} aria-pressed={albumId === a.id} onClick={() => setAlbumId(albumId === a.id ? '' : a.id)}>
                    {a.name}
                  </Chip>
                ))}
              </div>
            </div>
          )}
          {askName && (
            <Field label="Your name" hint={`So ${event.name} know who took them.`}>
              {(p) => <Input {...p} maxLength={40} autoComplete="given-name" value={name} onChange={(e) => setName(e.target.value)} />}
            </Field>
          )}
          <details className="group">
            <summary className="flex min-h-11 items-center gap-1.5 font-display text-sm font-bold text-ink-soft marker:content-none [&::-webkit-details-marker]:hidden">
              More options
              <svg aria-hidden viewBox="0 0 12 8" className="size-2.5 transition-transform group-open:rotate-180">
                <path d="M1 1.5 6 6.5 11 1.5" fill="none" stroke="currentColor" strokeWidth="2" />
              </svg>
            </summary>
            <div className="grid gap-4 pt-2">
              {event.suggestedTags.length > 0 && (
                <div role="group" aria-label="Suggested hashtags" className="flex flex-wrap gap-2">
                  {event.suggestedTags.map((t) => {
                    const on = picked.includes(t)
                    return (
                      <Chip key={t} tone="pine" on={on} aria-pressed={on} onClick={() => setPicked((all) => (on ? all.filter((x) => x !== t) : [...all, t]))}>
                        #{t}
                      </Chip>
                    )
                  })}
                </div>
              )}
              <Field label={event.suggestedTags.length ? 'More hashtags' : 'Hashtags'} hint="Separate them with spaces.">
                {(p) => <Input {...p} autoCapitalize="none" autoCorrect="off" value={more} onChange={(e) => setMore(e.target.value)} />}
              </Field>
              <ul className="grid list-disc gap-1 pl-5 text-[13px] text-ink-soft">
                <li>Keep this page open until your photos finish. If it closes, reopen it and we&apos;ll continue.</li>
                <li>The host gets your original photos, which can include the location. Other guests only get copies without it.</li>
              </ul>
            </div>
          </details>
        </div>
        <div className="sticky bottom-0 mt-auto bg-[linear-gradient(to_bottom,transparent,var(--color-paper)_50%)] px-4 pt-8 pb-[max(1.75rem,env(safe-area-inset-bottom))]">
          <Button type="submit" className="w-full" disabled={!chosen.length || busy}>
            {busy ? `Saving ${saved} of ${chosen.length}. Don't close this page yet.` : chosen.length ? `Add ${plural(chosen.length, 'photo')}` : 'Choose photos first'}
          </Button>
        </div>
      </form>
    </dialog>
  )
}
