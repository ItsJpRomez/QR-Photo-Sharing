import { api } from '@/lib/api'
import type { CoverState } from '@/modules/events/cover'
import type { HostEventDto } from '@/modules/events/events'
import { eventPath } from './queries'

export const COVER_ACCEPT = 'image/jpeg,image/png,image/webp,image/heic,image/heif,image/avif'

/** Sends a cover photo, waits for the worker to prepare it, and returns the event with its new cover. */
export async function uploadCover(eventId: string, file: File): Promise<HostEventDto> {
  const path = eventPath(eventId, '/cover')
  const { uploadId, put } = await api<{ uploadId: string; put: { url: string; headers: Record<string, string> } }>(path, {
    method: 'POST',
    body: { size: file.size, mime: file.type },
  })
  const sent = await fetch(put.url, { method: 'PUT', headers: put.headers, body: file })
  if (!sent.ok) throw new Error("The photo didn't upload. Please try again.")
  const { job } = await api<{ job: string }>(path, { method: 'PUT', body: { uploadId } })
  for (let tries = 0; tries < 60; tries++) {
    await new Promise((r) => setTimeout(r, 1000))
    const now = await api<CoverState>(`${path}?job=${job}`)
    if (now.state === 'failed') throw new Error(now.message)
    if (now.state === 'done') return api<HostEventDto>(eventPath(eventId))
  }
  throw new Error('This is taking longer than usual. Reload the page in a minute.')
}
