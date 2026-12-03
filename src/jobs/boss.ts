import { sql } from 'drizzle-orm'
import { fromDrizzle, PgBoss } from 'pg-boss'
import { config } from '@/config'
import type { Tx } from '@/db/client'

export type Jobs = {
  'photo.process': { photoId: string }
  'photo.purge': { eventId: string; photoId: string }
  'photo.download': { photoId: string }
  'cover.process': { eventId: string; uploadId: string }
  'export.build': { exportId: string }
  'photo.drive': { photoId: string }
}

const MINUTE = 60
// A worker that dies stops its heartbeat, so its jobs are picked up again within a minute.
const QUEUES: Record<keyof Jobs, Parameters<PgBoss['createQueue']>[1]> = {
  'photo.process': { retryLimit: 3, retryDelay: 2, retryBackoff: true, expireInSeconds: 5 * MINUTE, heartbeatSeconds: 30 },
  'photo.purge': { retryLimit: 10, retryDelay: 30, retryBackoff: true, expireInSeconds: 5 * MINUTE, heartbeatSeconds: 30 },
  'photo.download': { retryLimit: 3, retryDelay: 2, retryBackoff: true, expireInSeconds: 5 * MINUTE, heartbeatSeconds: 30 },
  'cover.process': { retryLimit: 1, retryDelay: 2, expireInSeconds: 5 * MINUTE, heartbeatSeconds: 30 },
  'export.build': { retryLimit: 3, retryDelay: 10, retryBackoff: true, expireInSeconds: 6 * 60 * MINUTE, heartbeatSeconds: 30 },
  // Google slows busy apps down, so wait it out; the cleanup backlog catches anything still missing.
  'photo.drive': { retryLimit: 6, retryDelay: 30, retryBackoff: true, expireInSeconds: 10 * MINUTE, heartbeatSeconds: 30 },
}

const shared = globalThis as unknown as { __boss?: Promise<PgBoss> }

async function open(): Promise<PgBoss> {
  const boss = new PgBoss({ connectionString: config.databaseUrl, max: 4, superviseIntervalSeconds: 20 })
  boss.on('error', (err) => console.error('Job queue problem', err.message))
  await boss.start()
  for (const [name, options] of Object.entries(QUEUES)) {
    await boss.createQueue(name, options)
    await boss.updateQueue(name, options) // when it already exists with older options
  }
  return boss
}

export function getBoss(): Promise<PgBoss> {
  shared.__boss ??= open().catch((err: unknown) => {
    shared.__boss = undefined // so the next call tries again
    throw err
  })
  return shared.__boss
}

/** Queues a job as part of a transaction: it runs only if the transaction commits. */
export async function enqueue<N extends keyof Jobs>(tx: Tx, name: N, data: Jobs[N]): Promise<void> {
  const boss = await getBoss()
  await boss.send(name, data, { db: fromDrizzle(tx, sql) })
}

/** Queues a job unless the same one was queued in the last minute. Its id, or null. */
export async function enqueueOnce<N extends keyof Jobs>(name: N, data: Jobs[N], key: string): Promise<string | null> {
  const boss = await getBoss()
  return boss.send(name, data, { singletonKey: key, singletonSeconds: MINUTE })
}
