import Link from 'next/link'
import { config } from '@/config'
import { Wordmark } from '@/features/ui/chip'

const LINKS = [
  ['/privacy', 'Privacy'],
  ['/terms', 'Terms'],
  ['/report', 'Report a photo'],
] as const

export function SiteFooter() {
  return (
    <footer className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-x-6 gap-y-2 px-5 py-6">
      <Wordmark name={config.appName} className="text-lg" />
      <nav aria-label="About" className="flex flex-wrap gap-x-4">
        {LINKS.map(([href, label]) => (
          <Link key={href} href={href} className="py-2 text-sm text-ink-soft hover:text-ink hover:underline">
            {label}
          </Link>
        ))}
      </nav>
    </footer>
  )
}
