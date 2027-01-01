import type { Metadata } from 'next'
import { LegalPage, type Section } from '@/features/public/legal-page'

export const metadata: Metadata = { title: 'Terms' }

const SECTIONS: Section[] = [
  ['Using this service', 'By creating an event or adding to one, you agree to these terms. If you don’t agree, please don’t use it.'],
  ['Your photos', 'You keep the rights to what you add. You let us store it, make smaller copies of it and show it as part of the event, and you let the host and their guests see and download it.'],
  ['What not to add', 'Anything illegal, anything that isn’t yours to share, or photos of people who asked you not to.'],
  ['Hosts', 'You are responsible for your event: who you give the link to, and removing photos that people object to.'],
  ['Keep your own copies', 'We work to keep photos safe, but we can’t promise that the service will always be available or that nothing will ever be lost. Keep the originals of anything you care about, and download your album after the event.'],
  ['Ending', 'You can stop at any time by deleting your photos, your event or your account. We may remove photos or close events that break these terms.'],
  ['Changes', 'If these terms change, the new version appears here with a new date.'],
]

export default function TermsPage() {
  return <LegalPage title="Terms" updated="31 December 2026" sections={SECTIONS} />
}
