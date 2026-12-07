'use client'

import { chipClass } from '@/features/ui/chip'
import type { TrendingTag } from '@/modules/events/tags'
import type { OpenEventDto } from '@/modules/events/view'
import type { ContributorDto } from '@/modules/photos/people'
import { firstName } from './people'
import { setAddress, useAddress } from './use-address'

type Props = { event: OpenEventDto; trending: TrendingTag[]; people: ContributorDto[] }

/** The album grouped by moment, when it has moments; otherwise everything. */
export const defaultView = (event: OpenEventDto) => (event.albums.length ? 'moments' : 'all')

export function viewList(event: OpenEventDto, trending: TrendingTag[]): { view: string; label: string }[] {
  return [
    ...(event.albums.length ? [{ view: 'moments', label: 'Moments' }] : []),
    { view: 'all', label: 'Everything' },
    ...(event.features.hearts ? [{ view: 'hearted', label: 'Loved' }] : []),
    { view: 'mine', label: 'Yours' },
    { view: 'featured', label: 'Featured' },
    ...event.albums.map((a) => ({ view: `album:${a.id}`, label: a.name })),
    ...trending.slice(0, 8).map((t) => ({ view: `tag:${t.norm}`, label: `#${t.display}` })),
  ]
}

/** What to call a view that isn't one of the chips: one person's photos, or the photos in no moment. */
function focusLabel(view: string, people: ContributorDto[]): string | null {
  if (view === 'loose') return 'Everything else'
  if (!view.startsWith('guest:')) return null
  const person = people.find((p) => p.id === view.slice(6))
  return person ? `${firstName(person.name)}’s photos` : 'One guest’s photos'
}

const ORDERS = { newest: 'Newest', taken: 'Time taken', featured: 'Featured first' } as const

export function Views({ event, trending, people }: Props) {
  const fallback = defaultView(event)
  const { view, order, href } = useAddress(fallback)
  const focus = focusLabel(view, people)
  const go = (v: string) => (v === fallback ? null : v)
  return (
    <div className="sticky top-0 z-10 bg-paper/95 backdrop-blur-sm">
      <div className="mx-auto flex max-w-6xl items-center gap-1 pr-3">
        <nav aria-label="Views" className="no-scrollbar fade-end flex min-w-0 flex-1 gap-2 overflow-x-auto py-3 pr-8 pl-4">
          {focus && (
            <a
              href={href({ view: null })}
              onClick={(e) => {
                if (e.metaKey || e.ctrlKey || e.shiftKey) return
                e.preventDefault()
                setAddress({ view: null })
              }}
              aria-current="true"
              className={chipClass(true, 'pine')}
            >
              {focus}
              <span aria-hidden className="text-base leading-none opacity-80">
                ×
              </span>
              <span className="sr-only">, show all</span>
            </a>
          )}
          {viewList(event, trending).map((v) => {
            const current = v.view === view
            return (
              <a
                key={v.view}
                href={href({ view: go(v.view) })}
                onClick={(e) => {
                  if (e.metaKey || e.ctrlKey || e.shiftKey) return
                  e.preventDefault()
                  setAddress({ view: go(v.view) })
                }}
                aria-current={current ? 'true' : undefined}
                className={chipClass(current)}
              >
                {v.label}
              </a>
            )
          })}
        </nav>
        {view !== 'hearted' && view !== 'moments' && <OrderPicker order={order || event.defaultOrder} isDefault={(o) => o === event.defaultOrder} />}
      </div>
    </div>
  )
}

/** A small text button. The select sits over the label, so the phone's own picker opens. */
function OrderPicker({ order, isDefault }: { order: string; isDefault: (o: string) => boolean }) {
  return (
    <label className="relative flex min-h-11 shrink-0 items-center gap-1 rounded-full px-2 font-display text-sm font-bold text-ink-soft focus-within:outline-3 focus-within:outline-pine hover:text-ink">
      {ORDERS[order as keyof typeof ORDERS] ?? 'Order'}
      <svg aria-hidden viewBox="0 0 12 8" className="size-2.5">
        <path d="M1 1.5 6 6.5 11 1.5" fill="none" stroke="currentColor" strokeWidth="2" />
      </svg>
      <select
        aria-label="Order"
        value={order}
        onChange={(e) => setAddress({ order: isDefault(e.target.value) ? null : e.target.value })}
        className="absolute inset-0 cursor-pointer opacity-0"
      >
        {Object.entries(ORDERS).map(([value, label]) => (
          <option key={value} value={value}>
            {label}
          </option>
        ))}
      </select>
    </label>
  )
}
