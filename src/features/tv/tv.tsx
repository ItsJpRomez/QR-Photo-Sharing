'use client'

import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useCallback, useEffect, useReducer, useRef, useState } from 'react'
import { contrast } from '@/lib/color'
import { api, ApiError } from '@/lib/api'
import type { Outgoing } from '@/modules/live/hub'
import type { TvDto } from '@/modules/tv/tv'
import { current, empty, MAX_SLIDES, slidesReducer, upcoming, type TvPhoto } from './slides'

/** Well within the time image links work. */
const REFRESH_MS = 30 * 60_000
const POLL_MS = 15_000
const RECONNECT_MS = 5000

const qrUrl = (svg: string) => `data:image/svg+xml;base64,${btoa(svg)}`

const PINE = '#1f3b2d'
const PEACH = '#e9a07f'
const CLAY = '#b4552f'
const STRIP = 5

const LOAD_MS = 5000
const KEEP = 80

/** Pictures this screen has, held so they stay available without a network. */
class Loaded {
  private readonly kept = new Map<string, HTMLImageElement>()

  has(id: string): boolean {
    return this.kept.has(id)
  }

  /** True once the picture is ready to show, so the screen never goes blank. */
  load(photo: TvPhoto): Promise<boolean> {
    const held = this.kept.get(photo.id)
    if (held) {
      this.keep(photo.id, held)
      return Promise.resolve(true)
    }
    return new Promise((resolve) => {
      const img = new Image()
      const late = setTimeout(() => resolve(false), LOAD_MS)
      const answer = (ok: boolean) => {
        clearTimeout(late)
        if (ok) this.keep(photo.id, img)
        resolve(ok)
      }
      img.onload = () => answer(true)
      img.onerror = () => answer(false)
      img.src = photo.displayUrl
    })
  }

  /** The address it was loaded from, which the browser still has even if the link has expired since. */
  src(photo: TvPhoto): string {
    return this.kept.get(photo.id)?.src ?? photo.displayUrl
  }

  drop(id: string): void {
    this.kept.delete(id)
  }

  private keep(id: string, img: HTMLImageElement): void {
    this.kept.delete(id)
    this.kept.set(id, img)
    for (const oldest of this.kept.keys()) {
      if (this.kept.size <= KEEP) break
      this.kept.delete(oldest)
    }
  }
}

function useWakeLock() {
  useEffect(() => {
    let lock: WakeLockSentinel | undefined
    const keepAwake = async () => {
      if (document.visibilityState !== 'visible' || !('wakeLock' in navigator)) return
      lock = await navigator.wakeLock.request('screen').catch(() => undefined)
    }
    void keepAwake()
    document.addEventListener('visibilitychange', keepAwake)
    return () => {
      document.removeEventListener('visibilitychange', keepAwake)
      void lock?.release().catch(() => {})
    }
  }, [])
}

export function Tv({ token, initial }: { token: string; initial: TvDto }) {
  useWakeLock()
  const client = useQueryClient()
  const path = `/api/tv/${token}`
  const { data: view, error } = useQuery({
    queryKey: ['tv', token],
    queryFn: () => api<TvDto>(path),
    initialData: initial,
    refetchInterval: REFRESH_MS,
    refetchIntervalInBackground: true,
  })
  const [slides, dispatch] = useReducer(slidesReducer, initial.photos, (photos) => slidesReducer(empty, { type: 'replace', photos }))
  const ended = error instanceof ApiError && error.code === 'not_found'
  const photo = current(slides)

  useEffect(() => dispatch({ type: 'replace', photos: view.photos }), [view.photos])

  const [pictures] = useState(() => new Loaded())
  const state = useRef(slides)
  useEffect(() => {
    state.current = slides
  }, [slides])

  // Moves on only to a picture that has loaded. When the next one won't, one that
  // is already here is shown instead; with none, what's on screen stays.
  const moving = useRef(false)
  const advance = useCallback(async () => {
    if (moving.current) return
    moving.current = true
    try {
      const { queue, fresh } = state.current
      const line = upcoming(state.current, queue.length + fresh.length)
      const [next] = line
      if (!next) return
      if (await pictures.load(next)) return dispatch({ type: 'show', id: next.id })
      void client.invalidateQueries({ queryKey: ['tv', token] }) // its link may have run out
      const here = line.find((p) => pictures.has(p.id))
      if (here) return dispatch({ type: 'show', id: here.id })
      for (const p of line.slice(1, 6)) if (await pictures.load(p)) return dispatch({ type: 'show', id: p.id })
    } finally {
      moving.current = false
    }
  }, [client, pictures, token])

  useEffect(() => {
    const timer = setInterval(() => void advance(), view.seconds * 1000)
    return () => clearInterval(timer)
  }, [advance, view.seconds])

  // A few are fetched ahead while there is a network.
  useEffect(() => {
    const on = current(slides)
    for (const p of [...(on ? [on] : []), ...upcoming(slides, 3)]) void pictures.load(p)
  }, [slides, pictures])

  useEffect(() => {
    let source: EventSource | undefined
    let retry: ReturnType<typeof setTimeout> | undefined
    let connected = false
    let stopped = false
    const refresh = () => void client.invalidateQueries({ queryKey: ['tv', token] })
    const receive = async (m: Outgoing) => {
      if (m.type !== 'photos') return m.type === 'event' || m.type === 'tv' || m.type === 'deleted' || m.type === 'access' ? refresh() : undefined
      try {
        const { photos, gone, stats } = await api<{ photos: TvPhoto[]; gone: string[]; stats: TvDto['stats'] }>(`${path}?ids=${m.ids.join(',')}`)
        for (const id of gone) pictures.drop(id)
        dispatch({ type: 'remove', ids: gone })
        dispatch({ type: 'add', photos: photos.toReversed() })
        // The newest and the counts on the code screen follow along too.
        const changed = new Set([...gone, ...photos.map((p) => p.id)])
        client.setQueryData<TvDto>(['tv', token], (v) =>
          v && { ...v, stats, photos: [...photos, ...v.photos.filter((p) => !changed.has(p.id))].slice(0, MAX_SLIDES) },
        )
      } catch {
        // Caught up by the next refresh.
      }
    }
    const connect = () => {
      if (stopped) return
      source = new EventSource(`${path}/stream`)
      source.onopen = () => {
        connected = true
        refresh()
      }
      source.onmessage = (e: MessageEvent<string>) => void receive(JSON.parse(e.data) as Outgoing)
      source.onerror = () => {
        connected = false
        if (source?.readyState === EventSource.CLOSED) {
          refresh()
          retry = setTimeout(connect, RECONNECT_MS)
        }
      }
    }
    connect()
    const poll = setInterval(() => !connected && refresh(), POLL_MS)
    return () => {
      stopped = true
      source?.close()
      clearInterval(poll)
      clearTimeout(retry)
    }
  }, [client, path, pictures, token])

  if (ended) {
    return (
      <main className="grid min-h-dvh place-items-center bg-pine p-8 text-center text-paper">
        <h1 className="text-4xl font-bold">This screen link was replaced. Open the new one from the host&apos;s Share page.</h1>
      </main>
    )
  }
  if (view.qr) return <Board view={view} qr={view.qr} src={(p) => pictures.src(p)} onBroken={() => void client.invalidateQueries({ queryKey: ['tv', token] })} />
  if (!photo) return <Invitation view={view} />
  return (
    <main className="fixed inset-0 cursor-none overflow-hidden bg-black text-white">
      <h1 className="sr-only">{view.name}</h1>
      <Slide key={photo.id} id={photo.id} src={pictures.src(photo)} onBroken={advance} />
      {(photo.uploader || photo.album) && (
        <p className="absolute bottom-[3vh] left-[3vh] flex max-w-[60vw] gap-[2vh] rounded-control bg-black/70 px-[2vh] py-[1vh] text-[3.2vh]">
          {photo.uploader && <bdi className="truncate font-bold">{photo.uploader}</bdi>}
          {photo.album && <span className="truncate">{photo.album}</span>}
        </p>
      )}
      {view.pin && (
        <p className="absolute right-[3vh] bottom-[3vh] rounded-control bg-black/70 px-[2vh] py-[1vh] font-mono text-[2.8vh]">
          PIN <strong>{view.pin}</strong>
        </p>
      )}
    </main>
  )
}

function Slide({ id, src, onBroken }: { id: string; src: string; onBroken: () => void }) {
  // Keeps the address it started with: a newer link to the same picture would only flicker.
  const [first] = useState(src)
  return <img data-testid="slide" data-photo={id} src={first} alt="" className="tv-slide absolute inset-0 size-full object-contain" onError={onBroken} />
}

/** The code with the newest photos beneath it: what most venue screens show. */
function Board({ view, qr, src, onBroken }: { view: TvDto; qr: string; src: (p: TvPhoto) => string; onBroken: () => void }) {
  const eyebrow = contrast(view.accent, PINE) >= 3 ? view.accent : PEACH
  const dot = contrast(view.accent, '#ffffff') >= 3 ? view.accent : CLAY
  const newest = view.photos.slice(0, STRIP)
  const { photos, guests } = view.stats
  return (
    <main className="fixed inset-0 grid cursor-none grid-cols-[1fr_37.5vw] overflow-hidden bg-pine text-paper">
      <h1 className="sr-only">{view.name}</h1>
      <div className="flex min-w-0 flex-col gap-[3.6vh] pt-[8.9vh] pl-[5vw]">
        <p className="truncate font-mono text-[2.45vh] font-medium tracking-[0.18em] uppercase" style={{ color: eyebrow }}>
          {view.name} · Live album
        </p>
        <p className="font-display text-[12.4vh] leading-[0.92] font-extrabold tracking-[-0.05em]">
          Scan to add
          <br />
          your photos.
        </p>
        <p className="text-[4vh] leading-[1.4] text-mist">
          {photos ? `${photos.toLocaleString('en')} so far, from ${guests.toLocaleString('en')} of you.` : 'Be the first to add one.'}
        </p>
        {view.pin && (
          <p className="font-mono text-[3vh] text-mist">
            PIN <strong className="text-paper">{view.pin}</strong>
          </p>
        )}
      </div>
      <div className="flex items-center justify-center pt-[6.7vh] pr-[5vw] pb-[26.7vh]">
        <div className="relative rounded-[4.9vh] bg-white p-[1.5vh]">
          <img src={qrUrl(qr)} alt="QR code" className="block size-[46vh]" />
          <span
            aria-hidden
            className="absolute top-1/2 left-1/2 grid size-[8.9vh] -translate-1/2 place-items-center rounded-[2.2vh] bg-white font-display text-[4.2vh] font-extrabold text-ink"
          >
            <span>
              g<span style={{ color: dot }}>.</span>
            </span>
          </span>
        </div>
      </div>
      <ul aria-label="Newest photos" className="absolute inset-x-[5vw] bottom-[6.7vh] flex gap-[2.2vh]">
        {newest.map((p) => (
          <li key={p.id} className="tv-slide relative h-[21.3vh] min-w-0 flex-1 overflow-hidden rounded-[3.1vh] bg-pine-deep">
            <img src={src(p)} alt="" className="size-full object-cover" onError={onBroken} />
            {p.uploader && (
              <bdi className="absolute bottom-[1.2vh] left-[1.2vh] max-w-[calc(100%-2.4vh)] truncate rounded-full bg-black/55 px-[1.4vh] py-[0.4vh] text-[2vh] font-semibold">
                {p.uploader}
              </bdi>
            )}
          </li>
        ))}
        {Array.from({ length: STRIP - newest.length }, (_, i) => (
          <li key={`empty-${i}`} aria-hidden className="h-[21.3vh] flex-1 rounded-[3.1vh] bg-white/6" />
        ))}
      </ul>
    </main>
  )
}

function Invitation({ view }: { view: TvDto }) {
  return (
    <main className="grid min-h-dvh place-items-center bg-pine p-[5vh] text-center text-paper">
      <div className="grid justify-items-center gap-[4vh]">
        <h1 className="font-display text-[9vh] leading-none font-extrabold tracking-[-0.04em]">{view.name}</h1>
        <p className="text-[4vh] text-mist">Photos will appear here</p>
        {view.pin && (
          <p className="font-mono text-[4vh] text-mist">
            PIN <strong className="text-paper">{view.pin}</strong>
          </p>
        )}
      </div>
    </main>
  )
}
