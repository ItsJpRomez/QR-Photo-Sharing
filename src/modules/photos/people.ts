import { and, desc, eq, sql } from 'drizzle-orm'
import { db } from '@/db/client'
import { participants, photos, type EventRow } from '@/db/schema'
import { requireCan } from '@/modules/access/can'
import { listAlbums } from '@/modules/events/albums'
import { joinedAt, listedFor, listPhotos, visibleTo, type PhotoDto, type Unlocked } from './query'

/** `id` is the guest's public one. `recent`: added photos in the last half hour. */
export type ContributorDto = { id: string; name: string; count: number; lastAt: string; recent: boolean }

const RECENT_MS = 30 * 60_000
// A minute's leeway for clocks that disagree; a time further ahead is not "just now".
const isRecent = (ago: number) => ago > -60_000 && ago < RECENT_MS

export type MomentDto = {
  /** The album, or null for photos in none. */
  id: string | null
  name: string
  count: number
  lastAt: string
  /** The newest few, to show it by. */
  photos: PhotoDto[]
}

const shown = (viewer: Unlocked, event: EventRow) => and(eq(photos.eventId, event.id), visibleTo(viewer), listedFor(viewer))

/** Everyone who added photos this person can see, most recently active first. */
export async function listContributors(viewer: Unlocked, event: EventRow, now = new Date()): Promise<ContributorDto[]> {
  requireCan(viewer, 'gallery.view', { event })
  const rows = await db
    .select({
      id: participants.publicId,
      name: participants.name,
      count: sql<number>`count(*)::int`,
      lastAt: sql<string>`max(${joinedAt})`.mapWith((v: string | Date) => new Date(v).toISOString()),
    })
    .from(photos)
    .innerJoin(participants, eq(participants.id, photos.participantId))
    .where(shown(viewer, event))
    .groupBy(participants.publicId, participants.name)
    .orderBy(desc(sql`max(${joinedAt})`))
    .limit(100)
  return rows.map((r) => ({ ...r, name: r.name || 'Guest', recent: isRecent(now.getTime() - new Date(r.lastAt).getTime()) }))
}

const LEADS = 3

/** The album's moments, each with its newest photos, most recently added to first. Photos in no album come as one more. */
export async function listMoments(viewer: Unlocked, event: EventRow): Promise<MomentDto[]> {
  requireCan(viewer, 'gallery.view', { event })
  const [albums, groups] = await Promise.all([
    listAlbums(event.id),
    db
      .select({
        albumId: photos.albumId,
        count: sql<number>`count(*)::int`,
        lastAt: sql<string>`max(${joinedAt})`.mapWith((v: string | Date) => new Date(v).toISOString()),
      })
      .from(photos)
      .where(shown(viewer, event))
      .groupBy(photos.albumId),
  ])
  const nameOf = new Map(albums.map((a) => [a.id, a.name]))
  const found = groups.filter((g) => g.albumId === null || nameOf.has(g.albumId))
    // Newest activity first, with the photos in no moment always last.
    .sort((a, b) => Number(a.albumId === null) - Number(b.albumId === null) || b.lastAt.localeCompare(a.lastAt))
  return Promise.all(
    found.map(async (g) => ({
      id: g.albumId,
      name: g.albumId === null ? 'Everything else' : nameOf.get(g.albumId)!,
      count: g.count,
      lastAt: g.lastAt,
      photos: (
        await listPhotos(viewer, event, {
          view: g.albumId === null ? { kind: 'loose' } : { kind: 'album', id: g.albumId },
          order: 'newest',
          limit: LEADS,
        })
      ).items,
    })),
  )
}
