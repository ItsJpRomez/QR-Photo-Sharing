'use client'

import { useQueryClient } from '@tanstack/react-query'
import Link from 'next/link'
import { useState, type CSSProperties, type ReactNode } from 'react'
import { LocalImage } from '@/features/gallery/local-files'
import { Button, ButtonLink } from '@/features/ui/button'
import { Eyebrow, LiveBadge } from '@/features/ui/chip'
import { cx } from '@/features/ui/cx'
import { Field, Input, Notice, Textarea } from '@/features/ui/field'
import type { EventKind, TitleStyle } from '@/modules/events/look'
import { api } from '@/lib/api'
import { contrast, textOn } from '@/lib/color'
import type { HostEventDto } from '@/modules/events/events'
import { COVER_ACCEPT, uploadCover } from './cover'
import { eventPath, hk } from './queries'
import { TimeZoneSelect } from './time-zone-select'

const KINDS: { kind: EventKind; label: string; hint: string; moments: string[] }[] = [
  { kind: 'wedding', label: 'Wedding', hint: 'Vows to the last dance', moments: ['Ceremony', 'Golden hour', 'Toasts', 'Dance floor'] },
  { kind: 'birthday', label: 'Birthday', hint: 'Any age, any size', moments: ['Arrivals', 'Cake', 'Games', 'Late night'] },
  { kind: 'company', label: 'Company event', hint: 'Offsites, launches, parties', moments: ['Talks', 'The team', 'Dinner', 'After party'] },
  { kind: 'party', label: 'Party', hint: 'Nights worth keeping', moments: ['Arrivals', 'Dance floor', 'Late night'] },
  { kind: 'conference', label: 'Conference', hint: 'Talks, booths, after-hours', moments: ['Keynote', 'Sessions', 'Booths', 'After-hours'] },
  { kind: 'other', label: 'Something else', hint: 'Reunions, trips, showers', moments: [] },
]

const SWATCHES = [
  ['#1f3b2d', 'Pine'],
  ['#b4552f', 'Clay'],
  ['#5a2550', 'Plum'],
  ['#23395b', 'Navy'],
  ['#a77f22', 'Ochre'],
] as const

const lines = (s: string) =>
  s
    .split(/[\n,]/)
    .map((x) => x.trim())
    .filter(Boolean)

const tone = (light: string, mid: string, deep: string): CSSProperties => ({
  background: `radial-gradient(120% 80% at 30% 20%, ${light} 0%, transparent 60%), linear-gradient(160deg, ${mid} 10%, ${deep} 100%)`,
})
const PREVIEW_TONES = [tone('#f3d29a', '#d9a066', '#9a5a2c'), tone('#f6d6d2', '#d9a3a0', '#a8676a'), tone('#e2ead7', '#a9bb9a', '#5f7656')]

type Draft = {
  kind: EventKind | null
  name: string
  eventDate: string
  timeZone: string
  accent: string
  titleStyle: TitleStyle
  cover: File | null
  welcome: string
  moments: string
  /** Whether the host has typed their own moments, so choosing another kind leaves them alone. */
  ownMoments: boolean
  tags: string
  pin: string
}

function Progress({ step, onBack }: { step: 1 | 2; onBack: () => void }) {
  return (
    <div className="flex items-center gap-3">
      {step === 1 ? (
        <Link href="/host" aria-label="Back to your events" className="grid size-11 shrink-0 place-items-center rounded-full bg-sheet text-lg">
          ←
        </Link>
      ) : (
        <button type="button" aria-label="Back" onClick={onBack} className="grid size-11 shrink-0 place-items-center rounded-full bg-sheet text-lg">
          ←
        </button>
      )}
      <span aria-hidden className="grid flex-1 grid-cols-3 gap-1.5">
        {[1, 2, 3].map((n) => (
          <span key={n} className={cx('h-1 rounded-full', n <= step ? 'bg-clay' : 'bg-line')} />
        ))}
      </span>
      <span className="font-display text-[13px] font-bold text-ink-soft">{step} of 3</span>
    </div>
  )
}

function Tile({ checked, onChange, children, name }: { checked: boolean; onChange: () => void; children: ReactNode; name: string }) {
  return (
    <label
      className={cx(
        'grid min-h-[88px] cursor-pointer content-start gap-1 rounded-[18px] px-4 py-3.5 has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-pine',
        checked ? 'bg-pine text-paper' : 'bg-sheet hover:bg-pine-wash',
      )}
    >
      <input type="radio" name={name} required className="sr-only" checked={checked} onChange={onChange} />
      {children}
    </label>
  )
}

function TheBasics({ draft, set, onNext }: { draft: Draft; set: (d: Partial<Draft>) => void; onNext: () => void }) {
  return (
    <form
      className="grid gap-6"
      onSubmit={(e) => {
        e.preventDefault()
        onNext()
      }}
    >
      <fieldset className="grid gap-4">
        <legend className="mb-4 text-[34px] leading-[1.02] font-extrabold tracking-[-0.04em]">What are we gathering for?</legend>
        <div className="grid grid-cols-2 gap-2">
          {KINDS.map((k) => (
            <Tile
              key={k.kind}
              name="kind"
              checked={draft.kind === k.kind}
              onChange={() => set({ kind: k.kind, ...(draft.ownMoments ? {} : { moments: k.moments.join('\n') }) })}
            >
              <span className="font-display text-[15px] font-extrabold">{k.label}</span>
              <span className={cx('text-[12.5px] leading-snug', draft.kind === k.kind ? 'text-mist' : 'text-ink-soft')}>{k.hint}</span>
            </Tile>
          ))}
        </div>
      </fieldset>
      <Field label="Album name" hint="Guests see this first, for example Amelia & Jonah.">
        {(p) => <Input {...p} required maxLength={80} value={draft.name} onChange={(e) => set({ name: e.target.value })} />}
      </Field>
      <Field label="Date">
        {(p) => <Input {...p} required type="date" value={draft.eventDate} onChange={(e) => set({ eventDate: e.target.value })} />}
      </Field>
      <details className="group">
        <summary className="cursor-pointer font-display text-[13px] font-bold text-clay-ink">Time zone: {draft.timeZone.replace(/_/g, ' ')}</summary>
        <div className="pt-3">
          <Field label="Time zone" hint="Photo times and closing time follow it.">
            {(p) => <TimeZoneSelect {...p} value={draft.timeZone} onChange={(e) => set({ timeZone: e.target.value })} />}
          </Field>
        </div>
      </details>
      <Button type="submit" className="sticky bottom-4">
        Continue
      </Button>
    </form>
  )
}

/** What a guest sees on arrival, drawn from the draft as it's being made. */
function Preview({ draft }: { draft: Draft }) {
  const button = contrast(draft.accent, '#ffffff') >= 3 ? draft.accent : '#1f3b2d'
  return (
    <div aria-hidden className="overflow-hidden rounded-[26px] bg-sheet shadow-float">
      <div className="relative h-[150px] bg-pine-wash" style={draft.cover ? undefined : PREVIEW_TONES[0]}>
        {draft.cover && <LocalImage file={draft.cover} className="absolute inset-0 size-full object-cover" />}
        <span className="absolute inset-0 bg-linear-to-t from-black/55 via-black/10 to-transparent" />
        <LiveBadge className="absolute top-3 right-3" />
        <p
          className={cx(
            'absolute right-4 bottom-3 left-4 truncate text-[26px] leading-none text-white',
            draft.titleStyle === 'classic' ? 'font-serif italic' : 'font-display font-extrabold tracking-[-0.04em]',
          )}
        >
          {draft.name || 'Your album'}
        </p>
      </div>
      <div className="grid grid-cols-3 gap-1.5 p-2">
        {PREVIEW_TONES.map((style, n) => (
          <span key={n} className="aspect-square rounded-[12px]" style={style} />
        ))}
      </div>
      <div className="px-2 pb-2">
        <span className="flex min-h-10 items-center justify-center rounded-[14px] font-display text-[13px] font-extrabold" style={{ background: button, color: textOn(button) }}>
          + Add your photos
        </span>
      </div>
    </div>
  )
}

function MakeItYours({ draft, set, busy, onSubmit }: { draft: Draft; set: (d: Partial<Draft>) => void; busy: boolean; onSubmit: () => void }) {
  const custom = !SWATCHES.some(([c]) => c === draft.accent)
  return (
    <form
      className="grid gap-6"
      onSubmit={(e) => {
        e.preventDefault()
        onSubmit()
      }}
    >
      <div className="grid gap-1.5">
        <h1 className="text-[34px] leading-[1.02] font-extrabold tracking-[-0.04em]">Make it feel like yours</h1>
        <p className="text-[15px] text-ink-soft">This is what guests see the moment they scan.</p>
      </div>
      <Preview draft={draft} />

      <div className="flex items-center gap-3">
        <span className="size-14 shrink-0 overflow-hidden rounded-[14px] bg-pine-wash" style={draft.cover ? undefined : PREVIEW_TONES[0]}>
          {draft.cover && <LocalImage file={draft.cover} className="size-full object-cover" />}
        </span>
        <span className="grid min-w-0 flex-1">
          <span className="font-display text-[15px] font-bold">Cover photo</span>
          {draft.cover ? (
            <span className="truncate font-mono text-xs text-ink-soft">{draft.cover.name}</span>
          ) : (
            <span className="text-[13px] text-ink-soft">Optional. Add one now or later.</span>
          )}
        </span>
        <label className="cursor-pointer rounded-control px-2 py-2 font-display text-sm font-bold text-clay-ink has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-pine">
          {draft.cover ? 'Change' : 'Choose'}
          <input
            type="file"
            accept={COVER_ACCEPT}
            aria-label="Cover photo"
            className="sr-only"
            onChange={(e) => {
              const file = e.target.files?.[0]
              if (file) set({ cover: file })
              e.target.value = ''
            }}
          />
        </label>
      </div>

      <fieldset className="grid gap-2.5">
        <legend className="mb-2.5 font-display text-[13px] font-bold">Accent colour</legend>
        <div className="flex flex-wrap items-center gap-2.5">
          {SWATCHES.map(([color, label]) => (
            <label
              key={color}
              title={label}
              className={cx(
                'grid size-11 cursor-pointer place-items-center rounded-full has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-pine',
                draft.accent === color && 'ring-2 ring-ink ring-offset-2 ring-offset-paper',
              )}
              style={{ background: color }}
            >
              <input type="radio" name="accent" aria-label={label} className="sr-only" checked={draft.accent === color} onChange={() => set({ accent: color })} />
            </label>
          ))}
          <label
            className={cx(
              'relative flex h-11 cursor-pointer items-center gap-2 rounded-full bg-sheet pr-4 pl-1.5 font-display text-[13px] font-bold has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-pine',
              custom && 'ring-2 ring-ink ring-offset-2 ring-offset-paper',
            )}
          >
            <span className="size-8 rounded-full" style={{ background: custom ? draft.accent : 'conic-gradient(#b4552f, #a77f22, #1f3b2d, #23395b, #5a2550, #b4552f)' }} />
            Custom
            <input type="color" aria-label="Custom colour" className="absolute inset-0 size-full cursor-pointer opacity-0" value={draft.accent} onChange={(e) => set({ accent: e.target.value })} />
          </label>
        </div>
      </fieldset>

      <fieldset>
        <legend className="mb-2.5 font-display text-[13px] font-bold">Title style</legend>
        <div className="grid grid-cols-2 gap-1 rounded-[18px] bg-sheet p-1">
          {(['modern', 'classic'] as const).map((style) => (
            <label
              key={style}
              className={cx(
                'grid min-h-12 cursor-pointer place-items-center rounded-[14px] has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-pine',
                draft.titleStyle === style ? 'bg-ink text-paper' : 'hover:bg-pine-wash',
                style === 'classic' ? 'font-serif text-lg italic' : 'font-display text-[15px] font-extrabold',
              )}
            >
              <input type="radio" name="titleStyle" className="sr-only" checked={draft.titleStyle === style} onChange={() => set({ titleStyle: style })} />
              {style === 'modern' ? 'Modern' : 'Classic'}
            </label>
          ))}
        </div>
      </fieldset>

      <details className="grid gap-4 rounded-card bg-sheet px-[18px] py-4 [&[open]>summary]:mb-4">
        <summary className="cursor-pointer font-display text-[15px] font-bold">More options</summary>
        <div className="grid gap-4">
          <Field label="Welcome message (optional)">
            {(p) => <Textarea {...p} maxLength={300} className="!bg-paper" value={draft.welcome} onChange={(e) => set({ welcome: e.target.value })} />}
          </Field>
          <Field label="Moments (optional)" hint="One per line. Guests can file photos under them, and you can change them later.">
            {(p) => <Textarea {...p} className="!bg-paper" value={draft.moments} onChange={(e) => set({ moments: e.target.value, ownMoments: true })} />}
          </Field>
          <Field label="Suggested hashtags (optional)" hint="One per line, for example #BrideSquad.">
            {(p) => <Textarea {...p} className="!bg-paper" value={draft.tags} onChange={(e) => set({ tags: e.target.value })} />}
          </Field>
          <Field label="PIN (optional)" hint="4 digits, printed on your table cards. Guests type it once.">
            {(p) => (
              <Input
                {...p}
                className="!bg-paper"
                inputMode="numeric"
                pattern="[0-9]{4}"
                autoComplete="off"
                value={draft.pin}
                onChange={(e) => set({ pin: e.target.value.replace(/\D/g, '').slice(0, 4) })}
              />
            )}
          </Field>
        </div>
      </details>

      <Button type="submit" className="sticky bottom-4" disabled={busy}>
        {busy ? 'Making your album…' : 'Create album'}
      </Button>
    </form>
  )
}

function Ready({ event, coverProblem }: { event: HostEventDto; coverProblem: string | null }) {
  const [copied, setCopied] = useState(false)
  const base = `/host/events/${event.id}`
  const row = 'flex min-h-[68px] items-center justify-between gap-4 rounded-[18px] bg-white/8 px-[18px] py-3 text-left hover:bg-white/12'
  return (
    <section className="fixed inset-0 z-40 overflow-y-auto bg-pine text-paper">
      <div className="mx-auto grid min-h-full max-w-xl content-start gap-5 px-5 pt-6 pb-8">
        <span aria-hidden className="grid grid-cols-3 gap-1.5">
          {[1, 2, 3].map((n) => (
            <span key={n} className="h-1 rounded-full bg-clay" />
          ))}
        </span>
        <div className="grid gap-2 pt-4">
          <Eyebrow onDark>Your album is ready</Eyebrow>
          <h1 className="text-[34px] leading-[1.02] font-extrabold tracking-[-0.04em]">Put it on every table.</h1>
        </div>
        {coverProblem && (
          <p role="alert" className="rounded-field bg-clay-wash px-4 py-3 text-[14px] text-ink">
            Your cover photo didn&rsquo;t upload: {coverProblem} Add it again in Album controls.
          </p>
        )}
        <div className="flex items-center gap-4 rounded-card bg-sheet p-4 text-ink">
          <img src={`${eventPath(event.id, '/qr')}?format=svg&v=${event.code}`} alt={`QR code for ${event.name}`} className="size-28 shrink-0" />
          <div className="grid min-w-0 gap-1.5">
            <p className="font-display text-xl leading-tight font-extrabold tracking-[-0.03em]">{event.name}</p>
            <p className="font-mono text-[11px] break-all text-ink-soft">{event.url.replace(/^https?:\/\//, '')}</p>
          </div>
        </div>
        <div className="grid gap-2">
          <Link href={`${base}/share`} className={row}>
            <span>
              <span className="block font-display text-[15px] font-bold">Print table cards</span>
              <span className="text-[13px] text-mist">Styled to match, ready to print</span>
            </span>
            <span aria-hidden>→</span>
          </Link>
          <Link href={`${base}/share#tv`} className={row}>
            <span>
              <span className="block font-display text-[15px] font-bold">Show on the venue screen</span>
              <span className="text-[13px] text-mist">New photos play live beside the code</span>
            </span>
            <span aria-hidden>→</span>
          </Link>
          <button
            type="button"
            className={row}
            onClick={async () => {
              await navigator.clipboard.writeText(event.url).catch(() => {})
              setCopied(true)
              setTimeout(() => setCopied(false), 2000)
            }}
          >
            <span>
              <span className="block font-display text-[15px] font-bold">{copied ? 'Link copied' : 'Copy the private link'}</span>
              <span className="text-[13px] text-mist">For guests who couldn&rsquo;t be there</span>
            </span>
            <span aria-hidden>{copied ? '✓' : '→'}</span>
          </button>
        </div>
        <ButtonLink href={base} variant="secondary" className="mt-4 !bg-paper shadow-none">
          Open your dashboard
        </ButtonLink>
      </div>
    </section>
  )
}

export function CreateEvent() {
  const client = useQueryClient()
  const [step, setStep] = useState<1 | 2>(1)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string>()
  const [made, setMade] = useState<{ event: HostEventDto; coverProblem: string | null } | null>(null)
  const [draft, setDraft] = useState<Draft>(() => ({
    kind: null,
    name: '',
    eventDate: new Date().toISOString().slice(0, 10),
    timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    accent: '#1f3b2d',
    titleStyle: 'modern',
    cover: null,
    welcome: '',
    moments: '',
    ownMoments: false,
    tags: '',
    pin: '',
  }))
  const set = (d: Partial<Draft>) => setDraft((now) => ({ ...now, ...d }))

  async function create() {
    setProblem(undefined)
    setBusy(true)
    try {
      const { cover, moments, tags, pin, kind, ...rest } = draft
      let event = await api<HostEventDto>('/api/host/events', {
        method: 'POST',
        body: {
          name: rest.name,
          eventDate: rest.eventDate,
          timeZone: rest.timeZone,
          welcome: rest.welcome,
          accent: rest.accent,
          titleStyle: rest.titleStyle,
          kind: kind ?? 'other',
          albums: lines(moments),
          tags: lines(tags),
          pin: pin || null,
        },
      })
      let coverProblem: string | null = null
      if (cover) {
        try {
          event = await uploadCover(event.id, cover)
        } catch (err) {
          coverProblem = (err as Error).message // the album is made; the cover can be added again later
        }
      }
      client.setQueryData(hk.event(event.id), event)
      await client.invalidateQueries({ queryKey: hk.events })
      setMade({ event, coverProblem })
    } catch (err) {
      setProblem((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  if (made) return <Ready event={made.event} coverProblem={made.coverProblem} />
  return (
    <main className="mx-auto grid max-w-xl gap-7 px-5 pt-6 pb-10">
      <Progress step={step} onBack={() => setStep(1)} />
      {problem && <Notice tone="danger">{problem}</Notice>}
      {step === 1 ? (
        <TheBasics draft={draft} set={set} onNext={() => setStep(2)} />
      ) : (
        <MakeItYours draft={draft} set={set} busy={busy} onSubmit={() => void create()} />
      )}
    </main>
  )
}
