import type { DriveConfig } from '@/config'

const TOKEN_URL = 'https://oauth2.googleapis.com/token'
const API = 'https://www.googleapis.com/drive/v3/files'
const UPLOAD = 'https://www.googleapis.com/upload/drive/v3/files'
export const FOLDER_TYPE = 'application/vnd.google-apps.folder'
/** Only files this app made itself. Google needs no review of the app for it. */
export const DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.file'

export class DriveError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly reason?: string,
  ) {
    super(message)
  }
}

type Fetch = typeof fetch

/** What Google says went wrong, in words a host can act on. Never the token. */
async function fail(what: string, res: Response): Promise<never> {
  let reason: string | undefined
  let detail = ''
  try {
    const body = (await res.json()) as { error?: string | { message?: string; errors?: { reason?: string }[] }; error_description?: string }
    if (typeof body.error === 'string') {
      reason = body.error
      detail = body.error_description ?? body.error
    } else {
      reason = body.error?.errors?.[0]?.reason
      detail = body.error?.message ?? ''
    }
  } catch {
    // not JSON: the status says enough
  }
  if (reason === 'invalid_grant')
    detail = 'Google no longer accepts the saved permission. Run scripts/drive-connect.ts again. If it keeps happening, publish the app in Google Cloud (testing mode permissions expire after 7 days).'
  if (reason === 'storageQuotaExceeded') detail = 'The Google Drive is full.'
  throw new DriveError(`Google Drive: ${what} failed (${res.status}${reason ? `, ${reason}` : ''}). ${detail}`.trim(), res.status, reason)
}

export class DriveClient {
  private token?: { value: string; until: number }

  constructor(
    private readonly drive: DriveConfig,
    private readonly fetcher: Fetch = fetch,
  ) {}

  get rootFolderId(): string {
    return this.drive.folderId
  }

  private async accessToken(): Promise<string> {
    if (this.token && this.token.until > Date.now()) return this.token.value
    const res = await this.fetcher(TOKEN_URL, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: this.drive.clientId,
        client_secret: this.drive.clientSecret,
        refresh_token: this.drive.refreshToken,
        grant_type: 'refresh_token',
      }),
    })
    if (!res.ok) return fail('signing in', res)
    const body = (await res.json()) as { access_token: string; expires_in: number }
    // A minute early, so a slow upload never starts with a dying token.
    this.token = { value: body.access_token, until: Date.now() + (body.expires_in - 60) * 1000 }
    return body.access_token
  }

  private async call(what: string, url: string, init: RequestInit = {}): Promise<Response> {
    const headers = new Headers(init.headers)
    headers.set('authorization', `Bearer ${await this.accessToken()}`)
    const res = await this.fetcher(url, { ...init, headers })
    if (!res.ok) return fail(what, res)
    return res
  }

  async createFolder(name: string, parentId: string): Promise<string> {
    const res = await this.call('making a folder', `${API}?fields=id`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ name, mimeType: FOLDER_TYPE, parents: [parentId] }),
    })
    return ((await res.json()) as { id: string }).id
  }

  /** Whether a folder this app made is still there and not in the bin. */
  async findFolder(id: string): Promise<boolean> {
    try {
      const res = await this.call('looking for a folder', `${API}/${encodeURIComponent(id)}?fields=trashed,mimeType`)
      const f = (await res.json()) as { trashed?: boolean; mimeType?: string }
      return !f.trashed && f.mimeType === FOLDER_TYPE
    } catch (err) {
      if (err instanceof DriveError && err.status === 404) return false
      throw err
    }
  }

  /** A file this app made earlier with this tag, so a retried job doesn't upload twice. */
  async findByTag(key: string, value: string): Promise<string | null> {
    const q = `appProperties has { key='${key}' and value='${value.replace(/['\\]/g, '')}' } and trashed = false`
    const res = await this.call('looking for a copy', `${API}?${new URLSearchParams({ q, fields: 'files(id)', pageSize: '1', spaces: 'drive' })}`)
    const { files } = (await res.json()) as { files: { id: string }[] }
    return files[0]?.id ?? null
  }

  /** A resumable upload, which Google accepts up to 5 TB. Returns the new file's id. */
  async upload(o: {
    name: string
    parentId: string
    body: Buffer
    contentType: string
    tags?: Record<string, string>
    time?: Date
  }): Promise<string> {
    const meta: Record<string, unknown> = { name: o.name, parents: [o.parentId], appProperties: o.tags ?? {} }
    if (o.time) meta.createdTime = meta.modifiedTime = o.time.toISOString()
    const start = await this.call('starting an upload', `${UPLOAD}?uploadType=resumable&fields=id`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json; charset=UTF-8',
        'x-upload-content-type': o.contentType,
        'x-upload-content-length': String(o.body.length),
      },
      body: JSON.stringify(meta),
    })
    const session = start.headers.get('location')
    if (!session) throw new DriveError('Google Drive: starting an upload failed (no upload address).', start.status)
    const res = await this.fetcher(session, {
      method: 'PUT',
      headers: { 'content-type': o.contentType },
      body: new Uint8Array(o.body),
    })
    if (!res.ok) return fail('uploading', res)
    return ((await res.json()) as { id: string }).id
  }

  /** To the bin, where the owner can still restore it for 30 days. Already gone is fine. */
  async trash(fileId: string): Promise<void> {
    try {
      await this.call('moving to the bin', `${API}/${encodeURIComponent(fileId)}?fields=id`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ trashed: true }),
      })
    } catch (err) {
      if (err instanceof DriveError && err.status === 404) return
      throw err
    }
  }
}

let instance: DriveClient | undefined

/** The app's Drive, or null when copying to Drive isn't set up. */
export function driveFrom(drive: DriveConfig | undefined): DriveClient | null {
  if (!drive) return null
  instance ??= new DriveClient(drive)
  return instance
}
