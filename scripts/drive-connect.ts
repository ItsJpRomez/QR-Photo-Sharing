// Gives the app permission to put photos in your Google Drive, once.
// Needs GDRIVE_CLIENT_ID and GDRIVE_CLIENT_SECRET in .env (see docs/setup.md).
// You sign in in your browser; the permission and the new folder's id are written
// to .env as GDRIVE_REFRESH_TOKEN and GDRIVE_FOLDER_ID, and never printed.
import { spawn } from 'node:child_process'
import { createHash, randomBytes } from 'node:crypto'
import fs from 'node:fs'
import http from 'node:http'
import type { AddressInfo } from 'node:net'
import { DRIVE_SCOPE, DriveClient } from '../src/modules/drive/client'

const ENV_FILE = '.env'
const clientId = process.env.GDRIVE_CLIENT_ID?.trim()
const clientSecret = process.env.GDRIVE_CLIENT_SECRET?.trim()
const folderName = process.env.APP_NAME?.trim() || 'Event Photos'

if (!clientId || !clientSecret) {
  console.error('Put GDRIVE_CLIENT_ID and GDRIVE_CLIENT_SECRET in .env first. docs/setup.md says where to get them.')
  process.exit(1)
}

function openBrowser(url: string): void {
  const [cmd, args] =
    process.platform === 'win32'
      ? ['rundll32', ['url.dll,FileProtocolHandler', url]]
      : process.platform === 'darwin'
        ? ['open', [url]]
        : ['xdg-open', [url]]
  spawn(cmd, args, { stdio: 'ignore', detached: true }).on('error', () => {}).unref()
}

/** Sets each name in .env, replacing an earlier line or adding one. */
function writeEnv(values: Record<string, string>): void {
  const text = fs.existsSync(ENV_FILE) ? fs.readFileSync(ENV_FILE, 'utf8') : ''
  const eol = text.includes('\r\n') ? '\r\n' : '\n'
  const lines = text.length ? text.split(/\r?\n/) : []
  for (const [name, value] of Object.entries(values)) {
    const at = lines.findIndex((l) => new RegExp(`^\\s*#?\\s*${name}=`).test(l))
    if (at >= 0) lines[at] = `${name}=${value}`
    else {
      if (lines.length && lines[lines.length - 1] === '') lines.pop()
      lines.push(`${name}=${value}`, '')
    }
  }
  fs.writeFileSync(ENV_FILE, lines.join(eol))
}

const verifier = randomBytes(32).toString('base64url')
const state = randomBytes(16).toString('base64url')

const code = await new Promise<{ code: string; redirect: string }>((resolve, reject) => {
  const server = http.createServer((req, res) => {
    const url = new URL(req.url ?? '/', 'http://127.0.0.1')
    if (url.pathname !== '/') return void res.writeHead(404).end()
    const error = url.searchParams.get('error')
    const got = url.searchParams.get('code')
    const ok = !error && got && url.searchParams.get('state') === state
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
    res.end(ok ? '<p>Done. You can close this tab and go back to the terminal.</p>' : '<p>That didn’t work. Go back to the terminal.</p>')
    server.close()
    if (ok) resolve({ code: got, redirect })
    else reject(new Error(error === 'access_denied' ? 'You declined in Google, so nothing changed.' : `Google sign-in failed: ${error ?? 'unexpected answer'}`))
  })
  let redirect = ''
  server.listen(0, '127.0.0.1', () => {
    redirect = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
    const auth = new URL('https://accounts.google.com/o/oauth2/v2/auth')
    auth.search = new URLSearchParams({
      client_id: clientId,
      redirect_uri: redirect,
      response_type: 'code',
      scope: DRIVE_SCOPE,
      access_type: 'offline',
      prompt: 'consent',
      state,
      code_challenge: createHash('sha256').update(verifier).digest('base64url'),
      code_challenge_method: 'S256',
    }).toString()
    console.log('Sign in with the Google account whose Drive should hold the photos.')
    console.log('If no browser opens, open this address yourself:\n')
    console.log(auth.toString() + '\n')
    openBrowser(auth.toString())
  })
  setTimeout(() => {
    server.close()
    reject(new Error('No answer from Google within 10 minutes, so nothing changed.'))
  }, 10 * 60_000).unref()
}).catch((err: Error) => {
  console.error(err.message)
  process.exit(1)
})

const res = await fetch('https://oauth2.googleapis.com/token', {
  method: 'POST',
  headers: { 'content-type': 'application/x-www-form-urlencoded' },
  body: new URLSearchParams({
    code: code.code,
    client_id: clientId,
    client_secret: clientSecret,
    redirect_uri: code.redirect,
    grant_type: 'authorization_code',
    code_verifier: verifier,
  }),
})
const token = (await res.json()) as { refresh_token?: string; error?: string; error_description?: string }
if (!res.ok || !token.refresh_token) {
  console.error(`Google didn't give a lasting permission: ${token.error_description ?? token.error ?? res.status}. Nothing changed.`)
  process.exit(1)
}

// The app may only see folders it made itself, so it makes the top folder too.
const drive = new DriveClient({ clientId, clientSecret, refreshToken: token.refresh_token, folderId: '' })
const kept = process.env.GDRIVE_FOLDER_ID?.trim()
const folderId = kept && (await drive.findFolder(kept)) ? kept : await drive.createFolder(folderName, 'root')

writeEnv({ GDRIVE_REFRESH_TOKEN: token.refresh_token, GDRIVE_FOLDER_ID: folderId })
console.log(
  folderId === kept
    ? 'Connected. Photos keep going to the same folder in your Google Drive.'
    : `Connected. Photos will go to a new "${folderName}" folder in your Google Drive.`,
)
console.log('Restart the web app and the worker so they pick up the change.')
