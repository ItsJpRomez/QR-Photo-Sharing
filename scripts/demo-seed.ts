/**
 * Makes the sample album that "See a sample album" on the home page opens:
 * a closed event full of soft, tonal stand-in photos, owned by a host nobody can sign in as.
 *
 *   npm run demo:seed            keeps the one already made
 *   npm run demo:seed -- --again replaces it
 */
import crypto from 'node:crypto'
import { eq } from 'drizzle-orm'
import sharp from 'sharp'
import { config } from '../src/config'
import { db, getPool } from '../src/db/client'
import { user } from '../src/db/auth-schema'
import { albums, events, participants, photoContributors, photos } from '../src/db/schema'
import { DEMO_HOST, demoEventCode } from '../src/modules/events/demo'
import { createEvent } from '../src/modules/events/events'
import { keys, storage } from '../src/modules/storage'

const again = process.argv.includes('--again')

const PALETTES = [
  ['#f3d29a', '#d9a066', '#9a5a2c'],
  ['#f6d6d2', '#d9a3a0', '#a8676a'],
  ['#ffd9b0', '#b9776a', '#3d2a3a'],
  ['#e2ead7', '#a9bb9a', '#5f7656'],
  ['#cfe5ee', '#8fb8c9', '#3f6f86'],
  ['#e6cfe0', '#a7779a', '#5a3550'],
  ['#fbe3c4', '#e0a96d', '#6b3f22'],
  ['#d9d3ea', '#8f86b5', '#2f2a4a'],
] as const

const GUESTS = ['Tita Marie', 'Jonah', 'Kat', 'Ben', 'Ana', 'Lola Fe', 'Miguel']
const MOMENTS = ['Ceremony', 'Golden hour', 'Toasts', 'Dance floor']
const COUNT = 32

/** A soft, out-of-focus "photo": a gradient with a few glowing discs. */
function tonalPhoto(n: number, width: number, height: number): Buffer {
  const [light, mid, deep] = PALETTES[n % PALETTES.length]!
  const rand = (k: number) => (Math.sin(n * 97.13 + k * 13.7) + 1) / 2
  const discs = Array.from({ length: 6 }, (_, k) => {
    const r = (0.08 + rand(k) * 0.18) * width
    return `<circle cx="${(rand(k + 10) * width).toFixed(0)}" cy="${(rand(k + 20) * height).toFixed(0)}" r="${r.toFixed(0)}" fill="${k % 2 ? light : '#ffffff'}" opacity="${(0.12 + rand(k + 30) * 0.25).toFixed(2)}"/>`
  }).join('')
  return Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">
      <defs>
        <linearGradient id="g" x1="0" y1="0" x2="0.4" y2="1"><stop offset="0" stop-color="${mid}"/><stop offset="1" stop-color="${deep}"/></linearGradient>
        <radialGradient id="h" cx="${(0.2 + rand(1) * 0.6).toFixed(2)}" cy="0.25" r="0.7"><stop offset="0" stop-color="${light}" stop-opacity="0.95"/><stop offset="1" stop-color="${light}" stop-opacity="0"/></radialGradient>
        <filter id="b"><feGaussianBlur stdDeviation="${(width / 40).toFixed(0)}"/></filter>
      </defs>
      <rect width="100%" height="100%" fill="url(#g)"/>
      <rect width="100%" height="100%" fill="url(#h)"/>
      <g filter="url(#b)">${discs}</g>
    </svg>`,
  )
}

async function put(key: string, body: Buffer, type: string) {
  await storage.put(key, body, type)
  return body.length
}

async function main() {
  const existing = await demoEventCode()
  if (existing && !again) {
    console.log(`The sample album is already there: ${config.appUrl}/e/${existing}`)
    console.log('Run `npm run demo:seed -- --again` to make a fresh one.')
    return
  }

  await db.insert(user).values({ ...DEMO_HOST, emailVerified: true }).onConflictDoNothing()
  if (existing) await db.update(events).set({ deletedAt: new Date() }).where(eq(events.code, existing))

  const today = new Date().toISOString().slice(0, 10)
  const event = await createEvent(DEMO_HOST.id, {
    name: 'Amelia & Jonah',
    eventDate: today,
    timeZone: 'Asia/Manila',
    welcome: '',
    accent: '#1f3b2d',
    albums: MOMENTS,
    tags: [],
    pin: null,
    kind: 'wedding',
    titleStyle: 'modern',
  })
  const moments = await db.select().from(albums).where(eq(albums.eventId, event.id))
  const momentId = (name: string) => moments.find((m) => m.name === name)!.id

  const people = await db
    .insert(participants)
    .values(GUESTS.map((name) => ({ eventId: event.id, tokenHash: crypto.randomUUID(), name })))
    .returning()

  const start = new Date(`${today}T07:30:00Z`) // 15:30 in Manila
  let bytes = 0
  for (let n = 0; n < COUNT; n++) {
    const portrait = n % 3 !== 1
    const [w, h] = portrait ? [1200, 1600] : [1600, 1200]
    const source = sharp(tonalPhoto(n, w, h))
    const original = await source.clone().jpeg({ quality: 88 }).toBuffer()
    const id = crypto.randomUUID()
    bytes += await put(keys.original(event.id, id, 'jpg'), original, 'image/jpeg')
    await put(keys.display(event.id, id), await source.clone().webp({ quality: 82 }).toBuffer(), 'image/webp')
    await put(keys.thumb(event.id, id), await source.clone().resize(480).webp({ quality: 80 }).toBuffer(), 'image/webp')

    const at = new Date(start.getTime() + n * 15 * 60_000) // one every quarter hour, into the night
    const by = people[(n * 5 + Math.floor(n / 3)) % people.length]!
    const moment = MOMENTS[Math.min(MOMENTS.length - 1, Math.floor((n / COUNT) * MOMENTS.length))]!
    await db.insert(photos).values({
      id,
      eventId: event.id,
      participantId: by.id,
      albumId: n % 7 === 6 ? null : momentId(moment),
      clientId: crypto.randomUUID(),
      status: 'live',
      sizeBytes: original.length,
      sha256: crypto.createHash('sha256').update(original).digest('hex'),
      mime: 'image/jpeg',
      ext: 'jpg',
      width: w,
      height: h,
      takenAt: at,
      reservedAt: at,
      uploadedAt: at,
      publishedAt: at,
      featured: n % 11 === 4,
      heartCount: Math.round(((Math.sin(n * 3.1) + 1) / 2) * 60),
      // Not a real Drive file: an empty id keeps these stand-ins out of the host's Google Drive.
      driveFileId: '',
    })
    await db.insert(photoContributors).values({ photoId: id, participantId: by.id, addedAt: at })
  }

  const coverId = crypto.randomUUID()
  const coverKey = keys.cover(event.id, coverId)
  await put(coverKey, await sharp(tonalPhoto(0, 1600, 1000)).webp({ quality: 82 }).toBuffer(), 'image/webp')
  // Closed, so visitors look around but can't add to it.
  await db
    .update(events)
    .set({ coverKey, frozenAt: new Date(), usedPhotos: COUNT, usedBytes: bytes })
    .where(eq(events.id, event.id))

  console.log(`Made the sample album with ${COUNT} photos: ${config.appUrl}/e/${event.code}`)
}

try {
  await main()
} finally {
  await getPool().end()
}
