import { describe, expect, test } from 'vitest'
import { DriveClient, DriveError } from '@/modules/drive/client'

const settings = { clientId: 'cid', clientSecret: 'secret', refreshToken: 'refresh', folderId: 'root-folder' }

type Seen = { url: string; method: string; headers: Headers; body: string | Uint8Array | null }

/** A stand-in for Google: answers by method and address, and remembers what it was asked. */
function fakeGoogle(answer: (r: Seen) => Response | undefined) {
  const seen: Seen[] = []
  const fetcher = (async (input: RequestInfo | URL, init: RequestInit = {}) => {
    const body = init.body instanceof URLSearchParams ? init.body.toString() : ((init.body as string | Uint8Array | undefined) ?? null)
    const r: Seen = { url: String(input), method: init.method ?? 'GET', headers: new Headers(init.headers), body }
    seen.push(r)
    if (r.url === 'https://oauth2.googleapis.com/token') return Response.json({ access_token: 'access-1', expires_in: 3600 })
    return answer(r) ?? new Response('unexpected', { status: 500 })
  }) as typeof fetch
  return { seen, fetcher }
}

describe('DriveClient', () => {
  test('signs in once with the saved permission and reuses the access token', async () => {
    const g = fakeGoogle(() => Response.json({ id: 'f1' }))
    const drive = new DriveClient(settings, g.fetcher)
    await drive.createFolder('Wedding (2027-01-31)', 'root-folder')
    await drive.createFolder('Party (2027-02-01)', 'root-folder')

    const tokenCalls = g.seen.filter((r) => r.url.includes('oauth2'))
    expect(tokenCalls).toHaveLength(1)
    expect(tokenCalls[0]!.body).toContain('grant_type=refresh_token')
    expect(tokenCalls[0]!.body).toContain('refresh_token=refresh')
    const make = g.seen.find((r) => r.method === 'POST' && r.url.startsWith('https://www.googleapis.com/drive/v3/files'))!
    expect(make.headers.get('authorization')).toBe('Bearer access-1')
    expect(JSON.parse(make.body as string)).toEqual({
      name: 'Wedding (2027-01-31)',
      mimeType: 'application/vnd.google-apps.folder',
      parents: ['root-folder'],
    })
  })

  test('uploads in two steps: metadata first, then the bytes to the session address', async () => {
    const g = fakeGoogle((r) => {
      if (r.url.startsWith('https://www.googleapis.com/upload/drive/v3/files'))
        return new Response(null, { status: 200, headers: { location: 'https://upload.test/session-1' } })
      if (r.url === 'https://upload.test/session-1') return Response.json({ id: 'file-9' })
    })
    const drive = new DriveClient(settings, g.fetcher)
    const body = Buffer.from('jpeg-bytes')
    const id = await drive.upload({
      name: '2027-01-31_183000_Ana.jpg',
      parentId: 'folder-1',
      body,
      contentType: 'image/jpeg',
      tags: { photoId: 'p1' },
      time: new Date('2027-01-31T10:30:00Z'),
    })

    expect(id).toBe('file-9')
    const start = g.seen.find((r) => r.url.includes('uploadType=resumable'))!
    expect(start.headers.get('x-upload-content-length')).toBe(String(body.length))
    expect(start.headers.get('x-upload-content-type')).toBe('image/jpeg')
    expect(JSON.parse(start.body as string)).toMatchObject({
      name: '2027-01-31_183000_Ana.jpg',
      parents: ['folder-1'],
      appProperties: { photoId: 'p1' },
      createdTime: '2027-01-31T10:30:00.000Z',
    })
    const put = g.seen.find((r) => r.url === 'https://upload.test/session-1')!
    expect(put.method).toBe('PUT')
    expect(Buffer.from(put.body as Uint8Array).toString()).toBe('jpeg-bytes')
  })

  test('finds an earlier copy by its tag, and says so when there is none', async () => {
    const g = fakeGoogle((r) => Response.json({ files: r.url.includes('p1') ? [{ id: 'old' }] : [] }))
    const drive = new DriveClient(settings, g.fetcher)
    expect(await drive.findByTag('photoId', 'p1')).toBe('old')
    expect(await drive.findByTag('photoId', "p2' or name contains '")).toBeNull()
    const q = new URL(g.seen.at(-1)!.url).searchParams.get('q')!
    expect(q).not.toContain("p2'") // a quote can't break out of the query
  })

  test('moving to the bin ignores a file that is already gone', async () => {
    const g = fakeGoogle(() => Response.json({ error: { message: 'File not found' } }, { status: 404 }))
    await expect(new DriveClient(settings, g.fetcher).trash('gone')).resolves.toBeUndefined()
    expect(g.seen.at(-1)!.method).toBe('PATCH')
    expect(JSON.parse(g.seen.at(-1)!.body as string)).toEqual({ trashed: true })
  })

  test('explains a full Drive and a withdrawn permission, without the token', async () => {
    const full = fakeGoogle(() =>
      Response.json({ error: { message: 'quota', errors: [{ reason: 'storageQuotaExceeded' }] } }, { status: 403 }),
    )
    const err = await new DriveClient(settings, full.fetcher).createFolder('x', 'y').catch((e: unknown) => e)
    expect(err).toBeInstanceOf(DriveError)
    expect((err as DriveError).message).toMatch(/Drive is full/)

    const revoked = (async () => Response.json({ error: 'invalid_grant' }, { status: 400 })) as unknown as typeof fetch
    const err2 = await new DriveClient(settings, revoked).createFolder('x', 'y').catch((e: unknown) => e)
    expect((err2 as DriveError).message).toMatch(/drive-connect/)
    expect((err2 as DriveError).message).not.toContain('refresh')
  })
})
