'use client'

import { useCallback } from 'react'
import { cx } from '@/features/ui/cx'
import type { QueueItem } from '@/features/upload-queue/types'

// The photos picked in this tab, so the upload list can show them while they send.
const picked = new Map<string, File>()
const keyOf = (name: string, size: number) => `${name}\u0000${size}`

export function rememberFiles(files: readonly File[]): void {
  for (const f of files) picked.set(keyOf(f.name, f.size), f)
}

export function fileFor(item: Pick<QueueItem, 'fileName' | 'size'>): File | undefined {
  return picked.get(keyOf(item.fileName, item.size))
}

/** "Ana's", "James'" */
export const possessive = (name: string) => (/s$/i.test(name.trim()) ? `${name.trim()}’` : `${name.trim()}’s`)

type LocalImageProps = { file: Blob | undefined; className?: string; onError?: () => void }

/** A photo still on this phone, shown from a short-lived address. */
export function LocalImage({ file, className, onError }: LocalImageProps) {
  const show = useCallback(
    (img: HTMLImageElement | null) => {
      if (!img || !file) return
      const url = URL.createObjectURL(file)
      img.src = url
      return () => URL.revokeObjectURL(url)
    },
    [file],
  )
  if (!file) return <span aria-hidden className={cx('block bg-pine-wash', className)} />
  return <img ref={show} alt="" decoding="async" className={cx('object-cover', className)} onError={onError} />
}
