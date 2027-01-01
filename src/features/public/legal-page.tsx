import Link from 'next/link'
import { config } from '@/config'

export type Section = readonly [heading: string, ...paragraphs: string[]]

type Props = { title: string; updated: string; sections: readonly Section[] }

export function LegalPage({ title, updated, sections }: Props) {
  return (
    <main className="mx-auto grid max-w-2xl gap-6 px-4 py-12">
      <Link href="/" className="font-semibold text-clay-ink underline">
        Home
      </Link>
      <h1 className="text-4xl font-bold">{title}</h1>
      <p className="text-sm text-ink-soft">Last updated {updated}.</p>
      {sections.map(([heading, ...paragraphs]) => (
        <section key={heading} className="grid gap-2">
          <h2 className="text-xl font-bold">{heading}</h2>
          {paragraphs.map((text) => (
            <p key={text}>{text}</p>
          ))}
        </section>
      ))}
      <section className="grid gap-2">
        <h2 className="text-xl font-bold">Contact</h2>
        <p>
          Questions or requests:{' '}
          <a className="font-semibold text-clay-ink underline" href={`mailto:${config.reportEmail}`}>
            {config.reportEmail}
          </a>
          .
        </p>
      </section>
    </main>
  )
}
