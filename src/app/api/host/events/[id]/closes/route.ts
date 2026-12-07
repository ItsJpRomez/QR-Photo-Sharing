import { z } from 'zod'
import { hostRoute } from '@/lib/host-route'
import { hostEvent, setClosesAt } from '@/modules/events/events'

const body = z.object({ closesAt: z.iso.datetime({ offset: true }).nullable() })

/** When uploads close by themselves: a time ahead, or null for only by hand. */
export const PUT = hostRoute<{ id: string }>(async (req, { event }) => {
  const { closesAt } = body.parse(await req.json())
  return Response.json(await hostEvent(await setClosesAt(event.id, closesAt ? new Date(closesAt) : null)))
})
