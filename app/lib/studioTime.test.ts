import { describe, it, expect, afterEach, vi } from 'vitest'
import { studioDateString } from './studioTime'
import { getActiveOoo, getBlockedDateResult } from './availability'
import { isValidSessionDate, computeBookingDateBounds } from './validation'

// The server runs on UTC, the studio is in Albuquerque (Mountain Time, with daylight saving). Around
// the studio's evening it is already tomorrow in UTC, which used to open or close a day early.

const at = (iso: string) => vi.setSystemTime(new Date(iso))

afterEach(() => vi.useRealTimers())

describe('the studio day', () => {
  it('moves to the next day at midnight studio time, not midnight UTC', () => {
    vi.useFakeTimers()
    at('2026-12-02T06:59:00Z') // 11:59pm MST
    expect(studioDateString()).toBe('2026-12-01')
    at('2026-12-02T07:00:00Z') // midnight MST
    expect(studioDateString()).toBe('2026-12-02')
  })

  it('follows daylight saving in summer', () => {
    vi.useFakeTimers()
    at('2026-07-01T05:59:00Z') // 11:59pm MDT on 30 June
    expect(studioDateString()).toBe('2026-06-30')
    at('2026-07-01T06:00:00Z') // midnight MDT
    expect(studioDateString()).toBe('2026-07-01')
  })
})

describe('away dates use the studio day', () => {
  const trip = [{ startDate: '2026-12-02', endDate: '2026-12-04', applyReturnBuffer: false }]

  it('does not start the away message the evening before', () => {
    vi.useFakeTimers()
    at('2026-12-02T03:00:00Z') // still 1 December in the studio
    expect(getActiveOoo(trip)).toBeNull()
  })

  it('keeps the away message through the last evening', () => {
    vi.useFakeTimers()
    at('2026-12-05T03:00:00Z') // evening of 4 December in the studio
    expect(getActiveOoo(trip)).not.toBeNull()
  })

  it('keeps blocking the last away day through its evening', () => {
    vi.useFakeTimers()
    at('2026-12-05T03:00:00Z')
    expect(getBlockedDateResult('2026-12-04', trip)).not.toBeNull()
  })
})

describe('booking dates use the studio day', () => {
  it('lets someone book the earliest allowed day on the evening before', () => {
    vi.useFakeTimers()
    at('2026-12-02T03:00:00Z') // 8pm on 1 December in the studio
    expect(isValidSessionDate('2026-12-03', { minLeadTimeHours: 48 })).toBe(true)
    expect(isValidSessionDate('2026-12-02', { minLeadTimeHours: 48 })).toBe(false)
  })

  it('offers the date picker the same earliest day', () => {
    vi.useFakeTimers()
    at('2026-12-02T03:00:00Z')
    expect(computeBookingDateBounds({ minLeadTimeHours: 48, maxBookingMonths: 24 }).minDate).toBe('2026-12-03')
  })
})

describe('the date picker and the server', () => {
  // Booking Settings takes any number of hours, not only whole days.
  it.each([12, 36])('agree on the first bookable day with %i hours notice', (minLeadTimeHours) => {
    vi.useFakeTimers()
    at('2026-12-01T15:00:00Z') // 8am MST

    const { minDate } = computeBookingDateBounds({ minLeadTimeHours })

    expect(isValidSessionDate(minDate, { minLeadTimeHours })).toBe(true)
  })
})