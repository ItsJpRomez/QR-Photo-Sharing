'use client'

import { useMutation, useQueryClient } from '@tanstack/react-query'
import { patchPhotos } from '@/features/gallery/cache'
import { eventApi } from '@/features/gallery/queries'
import { api } from '@/lib/api'
import type { PhotoDto } from '@/modules/photos/query'

type Answer = { heartCount: number; hearted: boolean }

export function useHeart(code: string, photo: PhotoDto) {
  const client = useQueryClient()
  const show = (change: Partial<PhotoDto>) => patchPhotos(client, code, { items: [{ ...photo, ...change }], gone: [] })
  return useMutation({
    mutationFn: (on: boolean) => api<Answer>(eventApi(code, `/photos/${photo.id}/heart`), { method: 'PUT', body: { on } }),
    // Shown at once, and taken back if it doesn't work.
    onMutate: (on) => {
      const before = { hearted: photo.hearted, heartCount: photo.heartCount }
      show({ hearted: on, heartCount: Math.max(0, (photo.heartCount ?? 0) + (on ? 1 : -1)) })
      return before
    },
    onSuccess: (answer) => show(answer),
    onError: (_err, _on, before) => before && show(before),
  })
}
