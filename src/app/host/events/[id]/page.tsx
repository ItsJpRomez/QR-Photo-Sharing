import { HostPhotos } from '@/features/host/host-photos'
import { Overview } from '@/features/host/overview'

export default async function EventPhotosPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  return (
    <div className="grid gap-8">
      <Overview id={id} />
      <section aria-labelledby="all-photos" className="grid gap-3">
        <h2 id="all-photos" className="text-xl font-extrabold tracking-[-0.03em]">
          Every photo
        </h2>
        <HostPhotos id={id} />
      </section>
    </div>
  )
}
