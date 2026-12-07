'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { authClient } from '@/auth/client'
import { Button, buttonClass } from '@/features/ui/button'
import { Wordmark } from '@/features/ui/chip'

export function HostNav({ appName }: { appName: string }) {
  const router = useRouter()
  return (
    <header>
      <nav aria-label="Account" className="mx-auto flex max-w-4xl items-center justify-between gap-4 px-5 py-3">
        <Link href="/host" aria-label={`${appName}, your events`} className="min-w-0 rounded-control py-1">
          <Wordmark name={appName} className="text-[24px] whitespace-nowrap" />
        </Link>
        <span className="flex shrink-0 items-center whitespace-nowrap">
          <Link href="/host/account" className={buttonClass({ variant: 'quiet', size: 'sm' })}>
            Account
          </Link>
          <Button
            variant="quiet"
            size="sm"
            onClick={async () => {
              await authClient.signOut()
              router.push('/')
              router.refresh()
            }}
          >
            Sign out
          </Button>
        </span>
      </nav>
    </header>
  )
}
