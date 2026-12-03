import { and, eq, inArray, isNull, lt } from 'drizzle-orm'
import { config } from '@/config'
import { db } from '@/db/client'
import { events, photos, type EventRow } from '@/db/schema'
import { enqueueOnce } from '@/jobs/boss'
import { fileName } from '@/modules/photos/downloads'
import { READY } from '@/modules/photos/query'
import { keys, storage } from '@/modules/storage'
import { driveFrom, type DriveClient } from './client'

/** Long enough that the photo's own job has had its turn. */
const BACKLOG_AFTER_MS = 10 * 60_000
const BACKLOG_AT_ONCE = 100

export const driveEnabled = (): boolean => Boolean(config.drive)

/** One folder per event, made on its first photo. Two jobs racing both make one: the loser bins its own. */
async function eventFolder(drive: DriveClient, event: EventRow): Promise<string> {
  if (event.driveFolderId) return event.driveFolderId
  const made = await drive.createFolder(`${event.name} (${event.eventDate})`, drive.rootFolderId)
  const [won] = await db
    .update(events)
    .set({ driveFolderId: made })
    .where(and(eq(events.id, event.id), isNull(events.driveFolderId)))
    .returning({ id: events.driveFolderId })
  if (won) return made
  await drive.trash(made)
  const [now] = await db.select({ id: events.driveFolderId }).from(events).where(eq(events.id, event.id))
  return now!.id!
}

/** Puts the photo's original in the event's Drive folder. Safe to run twice. */
export async function copyToDrive(photoId: string): Promise<void> {
  const drive = driveFrom(config.drive)
  if (!drive) return
  const [photo] = await db.select().from(photos).where(eq(photos.id, photoId))
  if (!photo || photo.driveFileId || !READY.includes(photo.status)) return
  const [event] = await db.select().from(events).where(eq(events.id, photo.eventId))
  if (!event || event.deletedAt) return // a restored event is caught up by the backlog

  const folder = await eventFolder(drive, event)
  const id =
    (await drive.findByTag('photoId', photo.id)) ??
    (await drive.upload({
      name: await fileName(event, photo, photo.ext!),
      parentId: folder,
      body: await storage.read(keys.original(event.id, photo.id, photo.ext!)),
      contentType: photo.mime!,
      tags: { photoId: photo.id, eventId: event.id },
      time: photo.takenAt ?? undefined,
    }))

  const [kept] = await db
    .update(photos)
    .set({ driveFileId: id })
    .where(and(eq(photos.id, photo.id), inArray(photos.status, READY)))
    .returning({ id: photos.id })
  if (!kept) await drive.trash(id) // deleted while it uploaded
  else console.log(`Copied photo ${photo.id} to Google Drive.`)
}

/** A deleted photo leaves Drive too, into the bin. */
export async function removeFromDrive(photoId: string): Promise<void> {
  const drive = driveFrom(config.drive)
  if (!drive) return
  const [photo] = await db.select({ driveFileId: photos.driveFileId }).from(photos).where(eq(photos.id, photoId))
  if (!photo?.driveFileId) return
  await drive.trash(photo.driveFileId)
  await db.update(photos).set({ driveFileId: null }).where(eq(photos.id, photoId))
  console.log(`Moved the Google Drive copy of photo ${photoId} to the bin.`)
}

/** Before a deleted event's records go. Throws when Drive can't be reached, so the event waits for the next run. */
export async function removeEventFolder(eventId: string): Promise<void> {
  const [event] = await db.select({ folder: events.driveFolderId }).from(events).where(eq(events.id, eventId))
  if (!event?.folder) return
  const drive = driveFrom(config.drive)
  if (!drive) {
    console.error(`Event ${eventId} has a Google Drive folder, but Drive isn't set up any more, so it stays in Drive.`)
    return
  }
  await drive.trash(event.folder)
}

/** Photos whose copy failed every try, or that came before Drive was connected. */
export async function driveBacklog(now: Date): Promise<void> {
  if (!driveEnabled()) return
  const waiting = await db
    .select({ id: photos.id })
    .from(photos)
    .innerJoin(events, eq(events.id, photos.eventId))
    .where(
      and(
        isNull(photos.driveFileId),
        inArray(photos.status, READY),
        lt(photos.reservedAt, new Date(now.getTime() - BACKLOG_AFTER_MS)),
        isNull(events.deletedAt),
      ),
    )
    .limit(BACKLOG_AT_ONCE)
  for (const p of waiting) await enqueueOnce('photo.drive', { photoId: p.id }, `drive:${p.id}`)
}
