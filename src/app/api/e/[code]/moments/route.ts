import { route } from '@/lib/route'
import { requireCan } from '@/modules/access/can'
import { resolveViewer } from '@/modules/access/viewer'
import { listMoments } from '@/modules/photos/people'

export const GET = route<{ code: string }>(async (req, { params }) => {
  const { event, viewer } = await resolveViewer({ code: (await params).code }, req)
  requireCan(viewer, 'gallery.view', { event })
  return Response.json({ moments: await listMoments(viewer, event) })
})
