'use client'

import { chipClass } from '@/features/ui/chip'
import type { TrendingTag } from '@/modules/events/tags'
import type { OpenEventDto } from '@/modules/events/view'
import { setAddress, useAddress } from './use-address'

type Props = { event: OpenEventDto; trending: TrendingTag[] }

export function viewList(event: OpenEventDto, trending: TrendingTag[]): { view: string; label: string }[] {
  return [
    { view: 'all', label: 'Everything' },
    ...(event.features.hearts ? [{ view: 'hearted', label: 'Loved' }] : []),
    { view: 'mine', label: 'Yours' },
    ...event.albums.map((a) => ({ view: `album:${a.id}`, label: a.name })),
    { view: 'featured', label: 'Featured' },
    ...trending.slice(0, 8).map((t) => ({ view: `tag:${t.norm}`, label: `#${t.display}` })),
  ]
}

const ORDERS = { newest: 'Newest', taken: 'Time taken', featured: 'Featured first' } as const

export function Views({ event, trending }: Props) {
  const { view, order, href } = useAddress()
  return (
    <div className="sticky top-0 z-10 bg-paper/95 backdrop-blur-sm">
      <div className="mx-auto flex max-w-6xl items-center gap-1 pr-3">
        <nav aria-label="Views" className="no-scrollbar fade-end flex min-w-0 flex-1 gap-2 overflow-x-auto py-3 pr-8 pl-4">
          {viewList(event, trending).map((v) => {
            const current = v.view === view
            return (
              <a
                key={v.view}
                href={href({ view: v.view === 'all' ? null : v.view })}
                onClick={(e) => {
                  if (e.metaKey || e.ctrlKey || e.shiftKey) return
                  e.preventDefault()
                  setAddress({ view: v.view === 'all' ? null : v.view })
                }}
                aria-current={current ? 'true' : undefined}
                className={chipClass(current)}
              >
                {v.label}
              </a>
            )
          })}
        </nav>
        {view !== 'hearted' && <OrderPicker order={order || event.defaultOrder} isDefault={(o) => o === event.defaultOrder} />}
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
