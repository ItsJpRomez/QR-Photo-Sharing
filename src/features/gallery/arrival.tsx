'use client'

import { useSyncExternalStore } from 'react'
import { Button } from '@/features/ui/button'
import { Field, Input } from '@/features/ui/field'
import { textOn } from '@/lib/color'
import type { OpenEventDto } from '@/modules/events/view'
import { possessive } from './local-files'

type Props = {
  event: OpenEventDto
  name: string
  onName: (name: string) => void
  onChoose: () => void
  onLook: () => void
}

const arrivedKey = (eventId: string) => `gather:arrived:${eventId}`

/** Whether to greet this guest before the album: first visit, no name yet, and uploads open. */
export function shouldGreet(event: OpenEventDto): boolean {
  if (event.me.kind !== 'guest' || event.me.name || !event.canUpload) return false
  try {
    return localStorage.getItem(arrivedKey(event.id)) === null
  } catch {
    return false
  }
}

const listeners = new Set<() => void>()
const dismissed = new Set<string>() // for when the browser won't keep it

export function markArrived(eventId: string): void {
  dismissed.add(eventId)
  try {
    localStorage.setItem(arrivedKey(eventId), '1')
  } catch {
    // Private mode: they'll just be greeted again next time.
  }
  for (const fn of listeners) fn()
}

function subscribe(fn: () => void) {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

/** Read on the phone only, so the page from the server never greets. */
export function useGreeting(event: OpenEventDto): boolean {
  return useSyncExternalStore(subscribe, () => !dismissed.has(event.id) && shouldGreet(event), () => false)
}

/** The first thing a guest sees after scanning. */
export function Arrival({ event, name, onName, onChoose, onLook }: Props) {
  const ink = event.coverUrl ? '#ffffff' : textOn(event.accent)
  return (
    <main className="mx-auto flex min-h-dvh max-w-xl flex-col pb-[max(1.75rem,env(safe-area-inset-bottom))]">
      <div
        className="relative isolate m-2.5 flex h-[380px] max-h-[48dvh] min-h-64 flex-col justify-end overflow-hidden rounded-[36px] p-6"
        style={{ background: event.accent, color: ink }}
      >
        {event.coverUrl && (
          <>
            <img src={event.coverUrl} alt="" className="absolute inset-0 -z-10 size-full object-cover" />
            <span aria-hidden className="absolute inset-0 -z-10 bg-[linear-gradient(to_bottom,rgb(0_0_0/0.05),rgb(0_0_0/0.15)_45%,rgb(0_0_0/0.65))]" />
          </>
        )}
        <p className="text-sm font-semibold opacity-90">You&rsquo;re invited to add to</p>
        <h1 className="mt-1 text-[36px] leading-[0.95] font-extrabold">{possessive(event.name)} album</h1>
      </div>
      <form
        className="flex flex-1 flex-col gap-6 px-5 pt-4"
        onSubmit={(e) => {
          e.preventDefault()
          onChoose()
        }}
      >
        <p className="text-[17px] whitespace-pre-line text-ink-soft">
          {event.welcome || 'Share what you captured today. Your photos go straight into their private album at full quality.'}
        </p>
        <Field label="Your name" hint={`So ${event.name} know who took them.`}>
          {(p) => <Input {...p} maxLength={40} autoComplete="given-name" value={name} onChange={(e) => onName(e.target.value)} />}
        </Field>
        <div className="mt-auto grid gap-3">
          <Button type="submit">Choose photos</Button>
          <Button variant="quiet" size="sm" onClick={onLook}>
            Just look around
          </Button>
          <p className="text-center font-mono text-[10.5px] font-medium tracking-[0.14em] text-ink-soft uppercase">
            No app · No account · Location removed
          </p>
        </div>
      </form>
    </main>
  )
}
