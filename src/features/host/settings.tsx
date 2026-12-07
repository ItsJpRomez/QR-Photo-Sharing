'use client'

import { useForm } from '@tanstack/react-form'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useRouter } from 'next/navigation'
import { useId, useState } from 'react'
import { Button, buttonClass } from '@/features/ui/button'
import { ConfirmDialog } from '@/features/ui/dialog'
import { Field, Input, Notice, Select, Textarea } from '@/features/ui/field'
import { Group, Row } from '@/features/ui/group'
import { Switch } from '@/features/ui/switch'
import { api } from '@/lib/api'
import { dateToZoned, zonedToDate } from '@/lib/zoned'
import type { HostEventDto } from '@/modules/events/events'
import type { EventPatch, SettingsPatch } from '@/modules/events/input'
import { EVENT_KINDS, eventLook, KIND_LABEL, type EventKind, type TitleStyle } from '@/modules/events/look'
import { COVER_ACCEPT, uploadCover } from './cover'
import { closingTime } from './format'
import { eventPath, hk, useEventChange, useHostEvent } from './queries'
import { TimeZoneSelect } from './time-zone-select'

const onPaper = '!bg-paper'

function Details({ event }: { event: HostEventDto }) {
  const save = useEventChange(event.id, (body: EventPatch) => api<HostEventDto>(eventPath(event.id), { method: 'PATCH', body }))
  const { name, eventDate, timeZone, welcome, accent } = event
  const form = useForm({
    defaultValues: { name, eventDate, timeZone, welcome, accent },
    onSubmit: async ({ value }) => {
      await save.mutateAsync(value).catch(() => {})
    },
  })
  return (
    <Group title="Details" className="py-4">
      <form
        className="grid gap-4"
        onSubmit={(e) => {
          e.preventDefault()
          void form.handleSubmit()
        }}
      >
        <form.Field name="name">
          {(f) => (
            <Field label="Album name">
              {(p) => <Input {...p} required maxLength={80} className={onPaper} value={f.state.value} onChange={(e) => f.handleChange(e.target.value)} />}
            </Field>
          )}
        </form.Field>
        <form.Field name="eventDate">
          {(f) => (
            <Field label="Date">
              {(p) => <Input {...p} required type="date" className={onPaper} value={f.state.value} onChange={(e) => f.handleChange(e.target.value)} />}
            </Field>
          )}
        </form.Field>
        <form.Field name="timeZone">
          {(f) => (
            <Field label="Time zone">
              {(p) => <TimeZoneSelect {...p} className={onPaper} value={f.state.value} onChange={(e) => f.handleChange(e.target.value)} />}
            </Field>
          )}
        </form.Field>
        <form.Field name="welcome">
          {(f) => (
            <Field label="Welcome message">
              {(p) => <Textarea {...p} maxLength={300} className={onPaper} value={f.state.value} onChange={(e) => f.handleChange(e.target.value)} />}
            </Field>
          )}
        </form.Field>
        <form.Field name="accent">
          {(f) => (
            <Field label="Accent colour">
              {(p) => <Input {...p} type="color" className="!w-24 !bg-paper !p-1" value={f.state.value} onChange={(e) => f.handleChange(e.target.value)} />}
            </Field>
          )}
        </form.Field>
        {save.error && <Notice tone="danger">{save.error.message}</Notice>}
        {save.isSuccess && <Notice tone="ok">Changes saved.</Notice>}
        <div>
          <Button type="submit" size="sm" disabled={save.isPending}>
            Save changes
          </Button>
        </div>
      </form>
    </Group>
  )
}

function Cover({ event }: { event: HostEventDto }) {
  const id = useId()
  const save = useEventChange(event.id, (file: File) => uploadCover(event.id, file))
  const remove = useEventChange(event.id, () => api<HostEventDto>(eventPath(event.id, '/cover'), { method: 'DELETE' }))
  const look = useEventChange(event.id, (body: SettingsPatch) => api<HostEventDto>(eventPath(event.id, '/settings'), { method: 'PATCH', body }))
  const problem = save.error ?? remove.error ?? look.error
  return (
    <Group title="How it looks">
      <div className="flex items-center gap-3.5 py-3.5">
        <span className="size-16 shrink-0 overflow-hidden rounded-[16px]" style={{ background: event.accent }}>
          {event.coverUrl && <img src={event.coverUrl} alt="Current cover" className="size-full object-cover" />}
        </span>
        <span className="grid flex-1 gap-0.5">
          <span className="font-display text-[15px] font-bold">Cover photo</span>
          <span className="text-[13px] text-ink-soft">{event.coverUrl ? 'Guests see it first.' : 'Your accent colour shows until you add one.'}</span>
        </span>
        <span className="flex flex-wrap justify-end gap-1">
          <input
            id={id}
            type="file"
            accept={COVER_ACCEPT}
            className="peer sr-only"
            disabled={save.isPending}
            onChange={(e) => {
              const file = e.target.files?.[0]
              if (file) save.mutate(file)
              e.target.value = ''
            }}
          />
          <label htmlFor={id} className={`${buttonClass({ variant: 'quiet', size: 'sm' })} cursor-pointer peer-focus-visible:outline-3 peer-focus-visible:outline-pine`}>
            <span className="sr-only">Choose cover photo</span>
            <span aria-hidden>{save.isPending ? 'Uploading…' : event.coverUrl ? 'Change' : 'Choose'}</span>
          </label>
          {event.coverUrl && (
            <Button variant="quiet" size="sm" disabled={remove.isPending} onClick={() => remove.mutate(undefined)}>
              Remove cover
            </Button>
          )}
        </span>
      </div>
      {problem && (
        <div className="py-3">
          <Notice tone="danger">{problem.message}</Notice>
        </div>
      )}
      <Row
        title="Title style"
        hint="How the album name is set on the cover."
        end={
          <Select
            aria-label="Title style"
            className="!min-h-11 !w-36 !bg-paper"
            value={eventLook(event).titleStyle}
            disabled={look.isPending}
            onChange={(e) => look.mutate({ titleStyle: e.target.value as TitleStyle })}
          >
            <option value="modern">Modern</option>
            <option value="classic">Classic</option>
          </Select>
        }
      />
      <Row
        title="Kind of event"
        hint="Shown beside the date."
        end={
          <Select
            aria-label="Kind of event"
            className="!min-h-11 !w-44 !bg-paper"
            value={eventLook(event).kind}
            disabled={look.isPending}
            onChange={(e) => look.mutate({ kind: e.target.value as EventKind })}
          >
            {EVENT_KINDS.map((k) => (
              <option key={k} value={k}>
                {KIND_LABEL[k]}
              </option>
            ))}
          </Select>
        }
      />
    </Group>
  )
}

function useSettingsChange(event: HostEventDto) {
  return useEventChange(event.id, (body: SettingsPatch) => api<HostEventDto>(eventPath(event.id, '/settings'), { method: 'PATCH', body }))
}

function Shared({ event }: { event: HostEventDto }) {
  const save = useSettingsChange(event)
  const s = event.settings
  return (
    <Group title="What gets shared">
      {save.error && (
        <div className="py-3">
          <Notice tone="danger">{save.error.message}</Notice>
        </div>
      )}
      <Switch
        label="Approve photos first"
        hint="New photos wait for your OK before anyone else sees them."
        checked={s.approval}
        disabled={save.isPending}
        onChange={(approval) => save.mutate({ approval })}
      />
      <Switch
        label="Guests can save photos"
        hint="One at a time, without location data."
        checked={s.guestDownloads}
        disabled={save.isPending}
        onChange={(guestDownloads) => save.mutate({ guestDownloads })}
      />
      <Row title="Location removed" hint="From every copy guests see" end={<span className="font-display text-[13px] font-bold">Always on</span>} />
    </Group>
  )
}

function Together({ event }: { event: HostEventDto }) {
  const save = useSettingsChange(event)
  const s = event.settings
  return (
    <Group title="What guests can do">
      {save.error && (
        <div className="py-3">
          <Notice tone="danger">{save.error.message}</Notice>
        </div>
      )}
      <Switch label="Hearts" hint="Guests can love a photo." checked={s.hearts} disabled={save.isPending} onChange={(hearts) => save.mutate({ hearts })} />
      <Switch label="Comments" hint="Guests can leave a note under a photo." checked={s.comments} disabled={save.isPending} onChange={(comments) => save.mutate({ comments })} />
      <Row
        title="Album order"
        hint="What guests see first."
        end={
          <Select
            aria-label="Album order"
            className="!min-h-11 !w-44 !bg-paper"
            value={s.defaultOrder}
            disabled={save.isPending}
            onChange={(e) => save.mutate({ defaultOrder: e.target.value as typeof s.defaultOrder })}
          >
            <option value="newest">Newest first</option>
            <option value="taken">Time taken</option>
            <option value="featured">Featured first</option>
          </Select>
        }
      />
    </Group>
  )
}

/** 2 am the night after the event, the usual end of a party. */
function suggestedClose(event: HostEventDto): string {
  const next = new Date(`${event.eventDate}T00:00:00Z`)
  next.setUTCDate(next.getUTCDate() + 1)
  return `${next.toISOString().slice(0, 10)}T02:00`
}

function WhenItEnds({ event }: { event: HostEventDto }) {
  const [editing, setEditing] = useState(false)
  const [local, setLocal] = useState(() => (event.closesAt ? dateToZoned(new Date(event.closesAt), event.timeZone) : suggestedClose(event)))
  const [problem, setProblem] = useState<string>()
  const schedule = useEventChange(event.id, (closesAt: string | null) =>
    api<HostEventDto>(eventPath(event.id, '/closes'), { method: 'PUT', body: { closesAt } }),
  )
  const save = (value: string | null) => {
    setProblem(undefined)
    let closesAt: string | null = null
    if (value) {
      const at = zonedToDate(value, event.timeZone)
      if (at.getTime() <= Date.now()) return setProblem('Choose a time that hasn’t passed yet.')
      closesAt = at.toISOString()
    }
    schedule.mutate(closesAt, { onSuccess: () => setEditing(false) })
  }
  const zone = event.timeZone.replace(/_/g, ' ')
  return (
    <Group title="When it ends">
      {event.frozen ? (
        <Row title="Uploads are closed" hint="Guests can look, but can’t add photos, hearts or comments." />
      ) : (
        <Row
          title="Close uploads"
          hint={event.closesAt ? `Automatically at ${closingTime(event.closesAt, event.timeZone)}` : 'Only when you close them'}
          end={
            !editing && (
              <Button variant="quiet" size="sm" onClick={() => setEditing(true)}>
                {event.closesAt ? 'Edit' : 'Set a time'}
              </Button>
            )
          }
        />
      )}
      {editing && !event.frozen && (
        <form
          className="grid gap-3 py-4"
          onSubmit={(e) => {
            e.preventDefault()
            save(local)
          }}
        >
          <Field label="Close uploads at" hint={`In the event’s time zone, ${zone}.`}>
            {(p) => <Input {...p} required type="datetime-local" className={onPaper} value={local} onChange={(e) => setLocal(e.target.value)} />}
          </Field>
          {(problem ?? schedule.error?.message) && <Notice tone="danger">{problem ?? schedule.error!.message}</Notice>}
          <div className="flex flex-wrap gap-2">
            <Button type="submit" size="sm" disabled={schedule.isPending}>
              Save time
            </Button>
            {event.closesAt && (
              <Button variant="quiet" size="sm" disabled={schedule.isPending} onClick={() => save(null)}>
                Don&rsquo;t close by itself
              </Button>
            )}
            <Button variant="quiet" size="sm" onClick={() => setEditing(false)}>
              Cancel
            </Button>
          </div>
        </form>
      )}
    </Group>
  )
}

/** The big switch at the bottom: close now, with a check first, or open again. */
function CloseNow({ event }: { event: HostEventDto }) {
  const [asking, setAsking] = useState(false)
  const freeze = useEventChange(event.id, (frozen: boolean) => api<HostEventDto>(eventPath(event.id, '/frozen'), { method: 'PUT', body: { frozen } }))
  return (
    <div className="grid gap-2">
      {freeze.error && <Notice tone="danger">{freeze.error.message}</Notice>}
      {event.frozen ? (
        <Button variant="secondary" disabled={freeze.isPending} onClick={() => freeze.mutate(false)}>
          Reopen uploads
        </Button>
      ) : (
        <Button variant="danger" onClick={() => setAsking(true)}>
          Close uploads now
        </Button>
      )}
      <ConfirmDialog
        open={asking}
        title="Close uploads now?"
        confirm="Close uploads"
        busy={freeze.isPending}
        onClose={() => setAsking(false)}
        onConfirm={() => freeze.mutate(true, { onSettled: () => setAsking(false) })}
      >
        <p>Guests can still look through the album, but can&rsquo;t add photos, hearts or comments. You can reopen it later.</p>
      </ConfirmDialog>
    </div>
  )
}

function Access({ event }: { event: HostEventDto }) {
  const client = useQueryClient()
  const [pin, setPin] = useState('')
  const [asking, setAsking] = useState(false)
  const [copied, setCopied] = useState(false)
  const savePin = useMutation({
    mutationFn: (value: string | null) => api(eventPath(event.id, '/pin'), { method: 'PUT', body: { pin: value } }),
    onSuccess: () => {
      setPin('')
      return client.invalidateQueries({ queryKey: hk.event(event.id) })
    },
  })
  const replace = useEventChange(event.id, () => api<HostEventDto>(eventPath(event.id, '/code'), { method: 'POST' }))
  return (
    <Group title="Who can get in">
      <form
        className="grid gap-3 py-4"
        onSubmit={(e) => {
          e.preventDefault()
          savePin.mutate(pin)
        }}
      >
        <Field
          label={event.hasPin ? 'New guest PIN' : 'Guest PIN'}
          hint={event.hasPin ? 'This event has a PIN. Changing it asks every guest for the new one.' : '4 digits. Without one, anyone with the link can look.'}
        >
          {(p) => (
            <Input
              {...p}
              required
              className="max-w-40 !bg-paper"
              inputMode="numeric"
              pattern="[0-9]{4}"
              autoComplete="off"
              value={pin}
              onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
            />
          )}
        </Field>
        {savePin.error && <Notice tone="danger">{savePin.error.message}</Notice>}
        {savePin.isSuccess && <Notice tone="ok">{savePin.variables === null ? 'PIN removed.' : 'PIN saved.'}</Notice>}
        <div className="flex flex-wrap gap-2">
          <Button type="submit" size="sm" disabled={savePin.isPending}>
            Save PIN
          </Button>
          {event.hasPin && (
            <Button variant="quiet" size="sm" disabled={savePin.isPending} onClick={() => savePin.mutate(null)}>
              Remove PIN
            </Button>
          )}
        </div>
      </form>
      <Row
        title="Private link"
        hint={<span className="font-mono text-xs break-all">{event.url.replace(/^https?:\/\//, '')}</span>}
        end={
          <Button
            variant="quiet"
            size="sm"
            onClick={async () => {
              await navigator.clipboard.writeText(event.url).catch(() => {})
              setCopied(true)
              setTimeout(() => setCopied(false), 2000)
            }}
          >
            {copied ? 'Copied' : 'Copy'}
          </Button>
        }
      />
      <div className="grid justify-items-start gap-2 py-3.5">
        <Row
          title="Lost control of the link?"
          hint="Make a new link and QR code. The old ones stop working."
          end={
            <Button variant="quiet" size="sm" onClick={() => setAsking(true)}>
              Replace link
            </Button>
          }
        />
        {replace.isSuccess && <Notice tone="ok">The link is replaced. Share the new one with your guests.</Notice>}
        {replace.error && <Notice tone="danger">{replace.error.message}</Notice>}
      </div>
      <ConfirmDialog
        open={asking}
        title="Replace the event link?"
        confirm="Replace link"
        busy={replace.isPending}
        onClose={() => setAsking(false)}
        onConfirm={() => replace.mutate(undefined, { onSettled: () => setAsking(false) })}
      >
        <p>Printed QR codes will stop working, and guests will need the new link.</p>
      </ConfirmDialog>
    </Group>
  )
}

function DeleteEvent({ event }: { event: HostEventDto }) {
  const client = useQueryClient()
  const router = useRouter()
  const [asking, setAsking] = useState(false)
  const remove = useMutation({
    mutationFn: () => api(eventPath(event.id), { method: 'DELETE' }),
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: hk.events })
      router.push('/host')
    },
  })
  return (
    <section className="grid gap-3 rounded-card border-2 border-clay/30 px-[18px] py-5">
      <h2 className="text-lg font-extrabold tracking-[-0.02em]">Delete event</h2>
      <p className="text-[14px] text-ink-soft">Guests lose access straight away. You can undo it for 7 days, then every photo is deleted for good.</p>
      {remove.error && <Notice tone="danger">{remove.error.message}</Notice>}
      <Button variant="danger" onClick={() => setAsking(true)}>
        Delete event
      </Button>
      <ConfirmDialog
        open={asking}
        title={`Delete ${event.name}?`}
        confirm="Delete event"
        busy={remove.isPending}
        onClose={() => setAsking(false)}
        onConfirm={() => remove.mutate(undefined, { onError: () => setAsking(false) })}
      >
        <p>Download the photos first if you want to keep them.</p>
      </ConfirmDialog>
    </section>
  )
}

export function Settings({ id }: { id: string }) {
  const { data: event } = useHostEvent(id)
  if (!event) return <p role="status">Loading album controls…</p>
  return (
    <div className="mx-auto grid max-w-xl gap-7">
      <h2 className="text-[28px] font-extrabold tracking-[-0.04em]">Album controls</h2>
      <Access event={event} />
      <Shared event={event} />
      <WhenItEnds event={event} />
      <CloseNow event={event} />
      <Together event={event} />
      <Cover event={event} />
      <Details event={event} />
      <DeleteEvent event={event} />
    </div>
  )
}
