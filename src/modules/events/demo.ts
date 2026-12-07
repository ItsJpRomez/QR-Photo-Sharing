import { and, desc, eq, isNull } from 'drizzle-orm'
import { db } from '@/db/client'
import { user } from '@/db/auth-schema'
import { events } from '@/db/schema'

/** The made-up host who owns the sample album. Nobody can sign in as them. */
export const DEMO_HOST = { id: 'gather-demo-host', email: 'demo@gather.invalid', name: 'gather sample album' }

/** The sample album's code, if `npm run demo:seed` has made one. */
export async function demoEventCode(): Promise<string | null> {
  try {
    const [row] = await db
      .select({ code: events.code })
      .from(events)
      .innerJoin(user, eq(user.id, events.ownerId))
      .where(and(eq(user.email, DEMO_HOST.email), isNull(events.deletedAt)))
      .orderBy(desc(events.createdAt))
      .limit(1)
    return row?.code ?? null
  } catch {
    return null // the home page still works without it
  }
}
