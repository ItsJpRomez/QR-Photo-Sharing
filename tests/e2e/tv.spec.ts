import { expect, type Page } from '@playwright/test'
import sharp from 'sharp'
import { readQr } from '../helpers/qr'
import { eventWithGuest, hostApi, newGuest, seedPhotos, test } from './helpers'

const shown = (tv: Page) => tv.getByTestId('slide')
const strip = (tv: Page) => tv.getByRole('list', { name: 'Newest photos' }).getByRole('listitem')
const shownId = (tv: Page) => shown(tv).getAttribute('data-photo')
const loaded = (tv: Page) => shown(tv).evaluate((i) => (i as HTMLImageElement).naturalWidth)

async function addPhoto(guest: Page) {
  const buffer = await sharp({ create: { width: 500, height: 400, channels: 3, background: '#3a9' } }).withExifMerge({ IFD0: { ImageDescription: crypto.randomUUID() } }).jpeg().toBuffer()
  await guest.getByLabel('Choose photos').setInputFiles([{ name: 'new.jpg', mimeType: 'image/jpeg', buffer }])
  await guest.getByRole('button', { name: 'Add 1 photo' }).click()
}

test('with no photos yet it invites the first one', async ({ page, browser }) => {
  const { event, guest: tv } = await eventWithGuest(page, browser)
  await tv.setViewportSize({ width: 1280, height: 720 })
  await tv.goto(event.tvUrl)
  await expect(tv.getByRole('heading', { name: 'Ana & Marco' })).toBeVisible()
  await expect(tv.getByText('Be the first to add one.')).toBeVisible()
  expect(await readQr(await tv.getByRole('img', { name: 'QR code' }).screenshot())).toBe(event.url)
})

test('a new photo shows within ten seconds and goes within two of being hidden', async ({ page, browser }) => {
  const { event, guest } = await eventWithGuest(page, browser)
  await seedPhotos(event.id, { count: 2 })
  const tv = await newGuest(page, browser)
  await tv.setViewportSize({ width: 1280, height: 720 })
  await hostApi(page, 'PATCH', `/api/host/events/${event.id}/settings`, { tv: { seconds: 3, showQr: false } })
  await tv.goto(event.tvUrl)
  await expect(shown(tv)).toBeVisible()
  const before = new Set([await shownId(tv)])
  await guest.goto(`/e/${event.code}`)
  await addPhoto(guest)
  const list = async () => (await (await tv.request.get(event.tvUrl.replace('/tv/', '/api/tv/'))).json()).photos as { id: string }[]
  await expect.poll(async () => (await list()).length, { timeout: 15_000 }).toBe(3)
  const fresh = (await list())[0]!.id
  expect(before.has(fresh)).toBe(false)
  await expect.poll(() => shownId(tv), { timeout: 10_000 }).toBe(fresh)
  await hostApi(page, 'POST', `/api/host/events/${event.id}/moderate`, { ids: [fresh], op: { kind: 'hide' } })
  await expect.poll(() => shownId(tv), { timeout: 2500 }).not.toBe(fresh)
})

test('the code screen shows the newest photos and the counts as they come in', async ({ page, browser }) => {
  const { event, guest } = await eventWithGuest(page, browser)
  await seedPhotos(event.id, { count: 2 })
  const tv = await newGuest(page, browser)
  await tv.setViewportSize({ width: 1280, height: 720 })
  await tv.goto(event.tvUrl)
  await expect(tv.getByText('Scan to add your photos.')).toBeVisible()
  await expect(tv.getByText(/^2 so far, from \d+ of you\.$/)).toBeVisible()
  await expect(strip(tv)).toHaveCount(2)
  expect(await readQr(await tv.getByRole('img', { name: 'QR code' }).locator('..').screenshot())).toBe(event.url)
  await guest.goto(`/e/${event.code}`)
  await addPhoto(guest)
  await expect(tv.getByText(/^3 so far, from \d+ of you\.$/)).toBeVisible({ timeout: 10_000 })
  await expect(strip(tv)).toHaveCount(3)
})

test('names, album and QR follow the settings', async ({ page, browser }) => {
  const { event, guest: tv } = await eventWithGuest(page, browser, { albums: ['Dance floor'], pin: '4821' })
  await seedPhotos(event.id, { count: 1, name: 'Ben', album: 'Dance floor' })
  await tv.setViewportSize({ width: 1280, height: 720 })
  await tv.goto(event.tvUrl)
  await expect(tv.getByText('Ben')).toBeVisible()
  await expect(tv.getByRole('img', { name: 'QR code' })).toBeVisible()
  await expect(tv.getByText('4821')).toHaveCount(0)
  await page.goto(`/host/events/${event.id}/share`)
  await page.getByRole('switch', { name: 'Show names' }).click()
  await page.getByLabel('Event PIN').fill('4821')
  await page.getByRole('button', { name: 'Show PIN on the TV' }).click()
  await expect(tv.getByText('Ben')).toHaveCount(0, { timeout: 6000 })
  await expect(tv.getByText('4821')).toBeVisible({ timeout: 6000 })
  // Without the code, the photos play full screen, with their album.
  await page.getByRole('switch', { name: 'Show QR code' }).click()
  await expect(tv.getByRole('img', { name: 'QR code' })).toHaveCount(0, { timeout: 6000 })
  await expect(shown(tv)).toBeVisible()
  await expect(tv.getByText('Dance floor')).toBeVisible()
  await expect(tv.getByText('4821')).toBeVisible()
})

test('without a network it keeps going through the photos it has', async ({ page, browser }) => {
  const { event, guest: tv } = await eventWithGuest(page, browser)
  await hostApi(page, 'PATCH', `/api/host/events/${event.id}/settings`, { tv: { seconds: 3, showQr: false } })
  await seedPhotos(event.id, { count: 3 })
  await tv.setViewportSize({ width: 1280, height: 720 })
  await tv.goto(event.tvUrl)
  const seen = new Set<string | null>()
  await expect.poll(async () => seen.add(await shownId(tv)).size, { timeout: 15_000, intervals: [500] }).toBe(3)
  await tv.context().setOffline(true)
  seen.clear()
  await expect.poll(async () => seen.add(await shownId(tv)).size, { timeout: 15_000, intervals: [500] }).toBe(3)
  expect(await loaded(tv)).toBeGreaterThan(0)
})

test('when the network drops before every photo has loaded, only loaded ones are shown', async ({ page, browser }) => {
  const { event, guest: tv } = await eventWithGuest(page, browser)
  await hostApi(page, 'PATCH', `/api/host/events/${event.id}/settings`, { tv: { seconds: 3, showQr: false } })
  const ids = await seedPhotos(event.id, { count: 8 })
  const have = new Set(ids.slice(0, 2))
  // Everything but the first two never arrives.
  await tv.route('**/api/storage/**/display/**', (r) => ([...have].some((id) => r.request().url().includes(id)) ? r.continue() : r.abort()))
  await tv.setViewportSize({ width: 1280, height: 720 })
  await tv.goto(event.tvUrl)
  await expect.poll(() => loaded(tv)).toBeGreaterThan(0)
  const seen = new Set<string | null>()
  for (let i = 0; i < 24; i++) {
    const id = await shownId(tv)
    seen.add(id)
    expect(have.has(id!), `showed ${id}`).toBe(true)
    await tv.waitForTimeout(500)
  }
  expect(seen.size).toBe(2)
})

test('left on for hours, it asks for new image links', async ({ page, browser }) => {
  const { event, guest: tv } = await eventWithGuest(page, browser)
  await hostApi(page, 'PATCH', `/api/host/events/${event.id}/settings`, { tv: { showQr: false } })
  await seedPhotos(event.id, { count: 2 })
  await tv.clock.install()
  await tv.setViewportSize({ width: 1280, height: 720 })
  await tv.goto(event.tvUrl)
  await expect.poll(() => loaded(tv)).toBeGreaterThan(0)
  let expired = true
  let asked = 0
  await tv.route('**/api/storage/**', (r) => (expired ? r.fulfill({ status: 403 }) : r.continue()))
  await tv.route(event.tvUrl.replace('/tv/', '/api/tv/') + '*', async (r) => {
    asked++
    expired = false
    await r.continue()
  })
  await tv.clock.fastForward('03:00:00')
  await expect.poll(() => asked, { timeout: 15_000 }).toBeGreaterThan(0)
  for (let i = 0; i < 4; i++) await tv.clock.fastForward(8000)
  await expect.poll(() => loaded(tv), { timeout: 15_000 }).toBeGreaterThan(0)
})

test('a replaced link stops working on the screen itself', async ({ page, browser }) => {
  const { event, guest: tv } = await eventWithGuest(page, browser)
  await hostApi(page, 'PATCH', `/api/host/events/${event.id}/settings`, { tv: { showQr: false } })
  await seedPhotos(event.id, { count: 1 })
  await tv.goto(event.tvUrl)
  await expect(shown(tv)).toBeVisible()
  await hostApi(page, 'POST', `/api/host/events/${event.id}/tv-token`)
  await expect(tv.getByText('This screen link was replaced')).toBeVisible({ timeout: 10_000 })
  await expect(shown(tv)).toHaveCount(0)
})

test('with reduced motion there is no crossfade', async ({ page, browser }) => {
  const { event, guest: tv } = await eventWithGuest(page, browser)
  await hostApi(page, 'PATCH', `/api/host/events/${event.id}/settings`, { tv: { showQr: false } })
  await seedPhotos(event.id, { count: 1 })
  await tv.emulateMedia({ reducedMotion: 'reduce' })
  await tv.goto(event.tvUrl)
  await expect(shown(tv)).toBeVisible()
  expect(await shown(tv).evaluate((el) => parseFloat(getComputedStyle(el).animationDuration))).toBeLessThan(0.05)
})
