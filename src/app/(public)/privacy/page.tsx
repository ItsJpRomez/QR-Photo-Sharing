import type { Metadata } from 'next'
import { config } from '@/config'
import { LegalPage, type Section } from '@/features/public/legal-page'

export const metadata: Metadata = { title: 'Privacy' }

/** Says what the app really does, so change it along with the app. Optional services are named only where they are set up. */
function sections(): Section[] {
  const { appName, drive, google } = config
  return [
    [
      'What we keep',
      'Hosts: your name, email address and a scrambled form of your password. Each time you sign in, we also record your IP address and the type of browser you used.',
      ...(google ? ['If you sign in with Google, we receive your name, email address and profile picture from Google instead of a password.'] : []),
      'Guests: a first name if you give one, and a random ID that lets your browser come back to the event. You don’t need an account.',
      'Events: the photos, hashtags, comments and hearts that people add. If an event has a PIN, we count tries by IP address for about a day, to stop people guessing it.',
    ],
    [
      'Who sees photos',
      'Anyone with the event’s link, and its PIN if it has one. The host can also show photos on a screen at the event.',
      'The host can download the original files, which may include when and where a photo was taken. Other guests get copies without the location.',
    ],
    ...(drive
      ? [
          [
            'The copy in Google Drive',
            `The people who run ${appName} also keep a full-quality copy of each photo in their own Google Drive. It is the original file, so it may include when and where the photo was taken.`,
            'When a photo is deleted here, its copy goes to the Google Drive bin, which Google empties after 30 days. The same happens to an event’s folder once the event is deleted for good.',
          ] as const,
        ]
      : []),
    [
      'Who else handles it',
      `${appName} runs on other companies’ services for hosting, photo storage and sending email. They handle this information only to provide those services. We don’t sell it, and we don’t use it for advertising.`,
    ],
    [
      'How long we keep it',
      'Until the host deletes the event or their account. Guests lose access straight away, and everything in the event is erased after 7 days, in case the host changes their mind.',
      'Guests can delete their own photos and comments at any time, from the browser they used.',
    ],
    [
      'Cookies and your browser',
      'We use two cookies: one keeps hosts signed in, and one recognises a returning guest. Neither is used for advertising.',
      'Photos waiting to be sent are kept in your browser until they arrive, so a lost signal doesn’t lose them.',
    ],
    ['Your choices', 'You can ask what we hold about you, or ask us to correct or delete it. If you are in a photo you didn’t agree to, ask the host first, as they can remove it straight away, or write to us.'],
  ]
}

export default function PrivacyPage() {
  return <LegalPage title="Privacy" updated="31 December 2026" sections={sections()} />
}
