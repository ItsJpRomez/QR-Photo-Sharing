'use client'

import { cx } from '@/features/ui/cx'
import type { ContributorDto } from '@/modules/photos/people'
import { setAddress } from './use-address'

const PASTELS = ['#f4e3da', '#e3e9e2', '#f3e6c4', '#dfe6f0', '#eedcea', '#e9e2d4', '#f6d9cc', '#d9e8e3']

export const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => [...w][0]!.toUpperCase())
    .join('') || '?'

export const firstName = (name: string) => name.trim().split(/\s+/)[0] || 'Guest'

/** The same soft colour for the same person, wherever they appear. */
export function pastelFor(id: string): string {
  let n = 0
  for (const ch of id) n = (n * 31 + ch.charCodeAt(0)) >>> 0
  return PASTELS[n % PASTELS.length]!
}

export function Avatar({ id, name, className }: { id: string; name: string; className?: string }) {
  return (
    <span
      aria-hidden
      className={cx('grid shrink-0 place-items-center rounded-full font-display font-bold text-ink', className)}
      style={{ background: pastelFor(id) }}
    >
      {initials(name)}
    </span>
  )
}

/** Everyone who has added photos, newest first. Tapping one shows just theirs. */
export function ContributorsRow({ people, current }: { people: ContributorDto[]; current: string | null }) {
  if (people.length < 2) return null // one person's photos are already everything
  return (
    <nav aria-label="Who added photos" className="mx-auto max-w-6xl">
      <ul className="no-scrollbar fade-end flex gap-3.5 overflow-x-auto px-5 pt-4 pb-1">
        {people.map((p) => {
          const on = current === p.id
          const { recent } = p
          return (
            <li key={p.id} className="shrink-0">
              <button
                type="button"
                aria-pressed={on}
                aria-label={`${p.name}: ${p.count} ${p.count === 1 ? 'photo' : 'photos'}${recent ? ', added recently' : ''}`}
                onClick={() => setAddress({ view: on ? null : `guest:${p.id}` })}
                className="grid w-[62px] justify-items-center gap-1.5 rounded-control py-0.5"
              >
                <span
                  className={cx(
                    'grid size-[54px] place-items-center rounded-full p-[3px] ring-2 ring-inset',
                    on ? 'ring-ink' : recent ? 'ring-clay' : 'ring-transparent',
                  )}
                >
                  <Avatar id={p.id} name={p.name} className="size-full text-[15px]" />
                </span>
                <span className={cx('w-full truncate text-center text-xs', on ? 'font-bold text-ink' : 'text-ink-soft')}>{firstName(p.name)}</span>
              </button>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}
