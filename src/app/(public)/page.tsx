import Link from 'next/link'
import { connection } from 'next/server'
import type { CSSProperties } from 'react'
import { config } from '@/config'
import { ButtonLink } from '@/features/ui/button'
import { Eyebrow, Wordmark } from '@/features/ui/chip'
import { demoEventCode } from '@/modules/events/demo'
import { qrSvg } from '@/modules/signs/qr'

const STEPS = [
  ['Place the code', 'Print table cards or put it on the venue screen. Guests who couldn’t make it get a private link.'],
  ['Guests add their view', 'Their camera opens the album. They choose photos and send. No app, no account.'],
  ['Keep every original', 'Watch the album fill in real time. Afterwards, download everything at full quality in one go.'],
] as const

const DETAILS = [
  ['Full original quality', 'Every photo is kept exactly as it was taken, sharp enough to frame.'],
  ['Unbothered by bad signal', 'Uploads wait on the phone and finish when the connection returns.'],
  ['You decide what’s shared', 'Add a PIN, approve photos first, hide anything, and close uploads when the night ends.'],
  ['Private by default', 'Location data is removed from every copy other guests see.'],
] as const

// Tonal stand-ins until there are real event photos to show.
const tone = (light: string, mid: string, deep: string): CSSProperties => ({
  background: `radial-gradient(120% 80% at 30% 20%, ${light} 0%, transparent 60%), linear-gradient(160deg, ${mid} 10%, ${deep} 100%)`,
})
const TONES = {
  amber: tone('#f3d29a', '#d9a066', '#9a5a2c'),
  rose: tone('#f6d6d2', '#d9a3a0', '#a8676a'),
  sky: tone('#cfe5ee', '#8fb8c9', '#3f6f86'),
  sage: tone('#e2ead7', '#a9bb9a', '#5f7656'),
  plum: tone('#e6cfe0', '#a7779a', '#5a3550'),
  dusk: tone('#ffd9b0', '#b9776a', '#3d2a3a'),
}

const KINDS: [string, CSSProperties][] = [
  ['Weddings', TONES.amber],
  ['Birthdays', TONES.rose],
  ['Company events', TONES.sky],
  ['Parties', TONES.plum],
  ['Conferences', TONES.sage],
]

function Photo({ style, className }: { style: CSSProperties; className: string }) {
  return <span aria-hidden className={`block shadow-chip ${className}`} style={style} />
}

/** One big photo, two small ones, someone adding more, and the card on the table. */
function HeroVisual() {
  const qr = qrSvg(config.appUrl, { dark: '#1d2a22' })
  return (
    <div aria-hidden className="relative mx-auto h-[410px] w-full max-w-[360px]">
      <Photo style={TONES.amber} className="absolute top-0 left-0 h-[290px] w-[220px] rounded-[24px]" />
      <Photo style={TONES.dusk} className="absolute top-[34px] right-0 h-[150px] w-[116px] rounded-[20px]" />
      <Photo style={TONES.sage} className="absolute top-[194px] right-0 h-[150px] w-[116px] rounded-[20px]" />
      <span className="absolute top-4 left-3 flex items-center gap-2 rounded-full bg-sheet py-1.5 pr-3.5 pl-1.5 text-[13px] font-semibold shadow-chip">
        <span className="grid size-6 place-items-center rounded-full bg-peach font-display text-[10px] font-bold">KL</span>
        Kat added 12 photos
      </span>
      <div className="absolute bottom-0 left-6 grid w-[176px] -rotate-4 justify-items-center gap-2 rounded-[18px] bg-sheet px-4 pt-4 pb-3 text-center shadow-float">
        <p className="font-display text-[19px] leading-none font-extrabold tracking-[-0.03em]">Share your photos</p>
        <img src={`data:image/svg+xml;base64,${Buffer.from(qr).toString('base64')}`} alt="" className="size-28" />
        <p className="text-[11px] text-ink-soft">Open your camera and scan</p>
      </div>
    </div>
  )
}

export default async function HomePage() {
  await connection() // the sample album is looked up on each visit
  const code = await demoEventCode()
  const sample = code ? `/e/${code}` : null
  return (
    <main className="overflow-x-clip">
      <nav aria-label="Main" className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 pt-5">
        <Link href="/" className="rounded-control py-1" aria-label={`${config.appName}, home`}>
          <Wordmark name={config.appName} />
        </Link>
        <Link href="/sign-in" className="rounded-full bg-sheet px-4 py-2 text-sm font-semibold hover:bg-pine-wash">
          Sign in
        </Link>
      </nav>

      <section className="mx-auto grid max-w-6xl items-center gap-12 px-5 pt-10 pb-6 md:grid-cols-[1.1fr_1fr] md:pt-20">
        <div className="grid gap-5">
          <Eyebrow>Private photo albums for events</Eyebrow>
          <h1 className="text-[clamp(2.875rem,6.5vw,4.75rem)] leading-[0.98] font-extrabold tracking-[-0.045em]">
            One code on the table. Every moment, from everyone.
          </h1>
          <p className="max-w-prose text-[17px] text-ink-soft">
            Guests scan, add what they captured, and the whole day comes together in one private album, with every original intact and no app to
            download.
          </p>
          <div className="grid gap-2.5 pt-2 sm:max-w-md">
            <ButtonLink href="/sign-up">Start your event</ButtonLink>
            {sample && (
              <ButtonLink href={sample} variant="secondary">
                See a sample album
              </ButtonLink>
            )}
          </div>
        </div>
        <HeroVisual />
      </section>

      <section aria-labelledby="how" className="mx-auto max-w-6xl px-5 pt-14">
        <Eyebrow>How it works</Eyebrow>
        <h2 id="how" className="mt-3 text-[32px] font-extrabold md:text-[40px]">
          Set up in minutes. Treasured for years.
        </h2>
        <ol className="mt-6 grid gap-2 md:grid-cols-3">
          {STEPS.map(([title, text], n) => (
            <li key={title} className="flex gap-4 rounded-card bg-sheet px-[18px] py-5">
              <span aria-hidden className="grid size-[34px] shrink-0 place-items-center rounded-full bg-clay font-display text-sm font-bold text-white">
                {n + 1}
              </span>
              <div>
                <h3 className="text-[17px] leading-tight font-extrabold tracking-[-0.02em]">{title}</h3>
                <p className="mt-1 text-[15px] text-ink-soft">{text}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      <section aria-labelledby="kinds" className="mx-auto max-w-6xl pt-14">
        <h2 id="kinds" className="px-5 text-[32px] font-extrabold md:text-[40px]">
          For every kind of gathering
        </h2>
        <ul className="no-scrollbar mt-5 flex gap-2.5 overflow-x-auto px-5 pb-2">
          {KINDS.map(([label, style]) => (
            <li key={label} className="relative h-[196px] w-[150px] shrink-0 overflow-hidden rounded-card" style={style}>
              <span className="absolute bottom-3 left-3 rounded-full bg-sheet px-3 py-1.5 font-display text-xs font-bold">{label}</span>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="count" className="mx-auto grid max-w-6xl gap-x-16 px-5 pt-14 md:grid-cols-[1fr_1.4fr]">
        <div>
          <Eyebrow>What you can count on</Eyebrow>
          <h2 id="count" className="mt-3 text-[32px] font-extrabold md:text-[40px]">
            Made for moments you can&rsquo;t redo.
          </h2>
        </div>
        <dl className="mt-6 divide-y divide-ink/14 border-y border-ink/14 md:mt-0">
          {DETAILS.map(([title, text]) => (
            <div key={title} className="py-4">
              <dt className="font-display text-[17px] font-extrabold tracking-[-0.02em]">{title}</dt>
              <dd className="mt-1 text-[15px] text-ink-soft">{text}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="mx-3 mt-14 mb-6 rounded-[30px] bg-pine px-6 py-10 text-paper md:mx-auto md:max-w-6xl md:px-12 md:py-16">
        <h2 className="max-w-lg text-[40px] font-extrabold">Ready before the first toast.</h2>
        <p className="mt-3 max-w-md text-[15px] text-mist">Set up your album now, and it&rsquo;s waiting the moment guests arrive.</p>
        <ButtonLink href="/sign-up" variant="accent" className="mt-7 w-full shadow-none sm:w-auto">
          Start your event
        </ButtonLink>
      </section>
    </main>
  )
}
