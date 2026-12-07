import { expect, test } from 'vitest'
import { dateToZoned, zonedToDate } from '@/lib/zoned'

test('a wall time in Manila is 8 hours ahead of UTC', () => {
  expect(zonedToDate('2026-06-13T02:00', 'Asia/Manila').toISOString()).toBe('2026-06-12T18:00:00.000Z')
  expect(dateToZoned(new Date('2026-06-12T18:00:00Z'), 'Asia/Manila')).toBe('2026-06-13T02:00')
})

test('summer and winter time in New York', () => {
  expect(zonedToDate('2026-07-04T23:30', 'America/New_York').toISOString()).toBe('2026-07-05T03:30:00.000Z')
  expect(zonedToDate('2026-12-31T23:30', 'America/New_York').toISOString()).toBe('2027-01-01T04:30:00.000Z')
})

test('a time skipped by the clocks going forward lands just after', () => {
  // 02:30 doesn't happen in New York on 8 March 2026.
  const at = zonedToDate('2026-03-08T02:30', 'America/New_York')
  expect(dateToZoned(at, 'America/New_York')).toBe('2026-03-08T03:30')
})

test('round trips in a half-hour zone', () => {
  const at = new Date('2026-01-15T20:45:00Z')
  expect(zonedToDate(dateToZoned(at, 'Asia/Kolkata'), 'Asia/Kolkata').toISOString()).toBe(at.toISOString())
})
