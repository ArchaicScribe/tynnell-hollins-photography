import { describe, it, expect, vi, afterEach } from 'vitest'
import { studioToday } from './studioTime'
import { getBlockedDateResult, getActiveOoo, getContactNotice, getLandingTimeOff, parseLocalDate, type BlockedRange } from './availability'

/** Local calendar day `days` from today as "YYYY-MM-DD", the shape a booking form submits. */
function dayOffset(days: number): string {
  const d = studioToday()
  d.setDate(d.getDate() + days)
  const mm = String(d.getMonth() + 1).padStart(2, '0')
  const dd = String(d.getDate()).padStart(2, '0')
  return `${d.getFullYear()}-${mm}-${dd}`
}

/**
 * The same day as a Payload date field value. Payload's drizzle adapter returns
 * date fields as full ISO timestamps, and the availability editor saves each day
 * as UTC midnight, so range fixtures must use this shape, not "YYYY-MM-DD".
 */
function isoDateOffset(days: number): string {
  return `${dayOffset(days)}T00:00:00.000Z`
}

// Payload reads a date back as a full timestamp ("2026-11-10T00:00:00.000Z", or noon from its date
// picker). Reading that as a bare date once meant no day was ever blocked.
describe('a booking date and her time off', () => {
  const blocked = (day: number, range: BlockedRange) => getBlockedDateResult(dayOffset(day), [range]) !== null

  it.each(['00', '12'])('blocks the first and last day, not the days either side (saved at %s:00)', (hour) => {
    const range = { startDate: `${dayOffset(5)}T${hour}:00:00.000Z`, endDate: `${dayOffset(10)}T${hour}:00:00.000Z`, applyReturnBuffer: false }

    expect([4, 5, 10, 11].map((day) => blocked(day, range))).toEqual([false, true, true, false])
  })

  it('stays blocked through the days she added for getting back', () => {
    const range = { startDate: isoDateOffset(5), endDate: isoDateOffset(10), applyReturnBuffer: true, returnBufferDays: 3 }

    expect([13, 14].map((day) => blocked(day, range))).toEqual([true, false])
  })
})

describe('whether she is away today', () => {
  const around = (from: number, to: number, more: Partial<BlockedRange> = {}) =>
    ({ startDate: isoDateOffset(from), endDate: isoDateOffset(to), applyReturnBuffer: false, ...more })

  it('is true on a one day trip, and false before a trip starts', () => {
    expect(getActiveOoo([around(0, 0)])).not.toBeNull()
    expect(getActiveOoo([around(10, 20)])).toBeNull()
  })

  it('ignores an entry with no dates instead of failing', () => {
    expect(getActiveOoo([{ startDate: null, endDate: null }])).toBeNull()
  })

  it('uses her own words, with the return date filled in everywhere she wrote it', () => {
    const range = around(-2, 2, { customerMessage: 'Back {returnDate}. Write after {returnDate}.' })

    for (const message of [getActiveOoo([range])?.message, getBlockedDateResult(dayOffset(1), [range])?.message]) {
      expect(message).toMatch(/^Back \w+ \d+, \d{4}\. Write after \w+ \d+, \d{4}\.$/)
    }
  })

  // "Back on January 5" while January 5 is still a day off sends people to a closed door.
  it('names the first day she can be booked again, not her last day off', () => {
    const range = around(-2, 2, { applyReturnBuffer: true, returnBufferDays: 3, customerMessage: '{returnDate}' })
    const open = [5, 6].find((day) => getBlockedDateResult(dayOffset(day), [range]) === null)!

    expect(open).toBe(6)
    expect(getActiveOoo([range])?.message).toBe(
      parseLocalDate(dayOffset(open)).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' }),
    )
  })

  // A message field that was typed in and then emptied is saved as empty text.
  it('falls back to the standard words when her message was cleared', () => {
    const range = around(-2, 2, { customerMessage: '' })

    expect(getActiveOoo([range])?.message).toContain('will be back accepting inquiries on')
    expect(getBlockedDateResult(dayOffset(1), [range])?.message).toContain('not currently available')
  })
})

// She can enter a trip inside her holiday, or a second block starting the day after the first
// ends. Visitors must be told the day she is really back, not the end of the first block she
// happens to have listed first.
describe('time off entered as more than one block', () => {
  const around = (from: number, to: number, more: Partial<BlockedRange> = {}): BlockedRange =>
    ({ startDate: isoDateOffset(from), endDate: isoDateOffset(to), applyReturnBuffer: false, customerMessage: '{returnDate}', ...more })
  const longDay = (days: number) =>
    parseLocalDate(dayOffset(days)).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })

  it('says she is back after the later block when two blocks overlap, whichever is listed first', () => {
    const holiday = around(-5, 5)
    const trip = around(-1, 12)

    expect(getActiveOoo([holiday, trip])?.message).toBe(longDay(13))
    expect(getActiveOoo([trip, holiday])?.message).toBe(longDay(13))
  })

  it('says she is back after the last of two blocks that run on from each other', () => {
    const first = around(-2, 2)
    const second = around(3, 8)

    expect(getActiveOoo([first, second])?.message).toBe(longDay(9))
    expect(getBlockedDateResult(dayOffset(1), [first, second])?.message).toBe(longDay(9))
  })

  it('tells the landing page visitors the dates of both blocks, not only the first', () => {
    const first = around(10, 14)
    const second = around(15, 20)
    const shown = getLandingTimeOff([first, second])

    expect(shown?.dates).toBe(`${longDay(10)} to ${longDay(20)}`)
    expect(shown?.lastDay).toBe(longDay(20).replace(/, \d{4}$/, ''))
  })
})

describe('the contact page notice before a trip', () => {
  const longDay = (days: number) =>
    parseLocalDate(dayOffset(days)).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })

  // Her message is written for while she is gone ("I am currently away...").
  it('names the days she will be gone, and does not say she is away yet', () => {
    const trip = {
      startDate: isoDateOffset(3),
      endDate: isoDateOffset(5),
      applyReturnBuffer: true,
      customerMessage: 'I am currently away. Please check back on {returnDate}.',
    }

    const notice = getContactNotice([trip])
    expect(notice).toContain(`I will be away from ${longDay(3)} through ${longDay(5)}.`)
    expect(notice).not.toContain('currently away')
  })

  it('says nothing more than a week ahead', () => {
    expect(getContactNotice([{ startDate: isoDateOffset(8), endDate: isoDateOffset(9) }])).toBeNull()
  })
})

describe('the landing page notice about time off', () => {
  const holidays: BlockedRange = {
    startDate: '2026-12-15T00:00:00.000Z',
    endDate: '2027-01-05T00:00:00.000Z',
    applyReturnBuffer: true,
    returnBufferDays: 2,
  }
  // Midday in New Mexico on the given day.
  const on = (day: string) => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date(`${day}T19:00:00Z`))
    return getLandingTimeOff([holidays])
  }
  afterEach(() => {
    vi.useRealTimers()
  })

  it('tells visitors the dates before the trip, through the last day she gave', () => {
    const announced = { dates: 'December 15, 2026 to January 5, 2027', lastDay: 'January 5' }
    expect(on('2026-12-07')).toEqual({ ...announced, startsOn: 'December 15' })
    expect(on('2027-01-05')).toEqual(announced)
  })

  it('comes down the day after, even with recovery days still blocked for booking', () => {
    expect(on('2027-01-06')).toBeNull()
  })

  it('says nothing about time off that is more than a month ahead', () => {
    expect(on('2026-11-01')).toBeNull()
  })
})
