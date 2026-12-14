/**
 * Shared helpers for OOO / blocked availability detection.
 * Used by the contact API route, Stripe webhook, contact page and landing page.
 */

import { studioToday } from './studioTime'

export interface BlockedRange {
  internalLabel?: string | null
  startDate?: string | null
  endDate?: string | null
  applyReturnBuffer?: boolean | null
  returnBufferDays?: number | null
  customerMessage?: string | null
}

export interface ActiveOoo {
  returnDate: Date
  /** customerMessage with {returnDate} placeholder resolved */
  message: string
}

/**
 * Parses a "YYYY-MM-DD" date string as local midnight, not UTC midnight.
 * `new Date(dateOnlyString)` parses date-only strings as UTC per the ISO 8601
 * spec, which silently shifts the calendar day by one in any timezone behind
 * UTC (every US timezone). Date-only strings from Payload date fields always
 * mean "this calendar day" in the studio's local timezone, so they must be
 * parsed as local, matching how submitted booking dates are constructed.
 *
 * Accepts full ISO timestamps too, which is what Payload actually returns:
 * the drizzle adapter reads date fields back as `toISOString()` output
 * ("2026-11-10T00:00:00.000Z"), so only the leading date portion is used.
 */
export function parseLocalDate(dateStr: string): Date {
  const [year, month, day] = dateStr.slice(0, 10).split('-').map(Number)
  return new Date(year, (month ?? 1) - 1, day ?? 1)
}

// The last day nothing can be booked: her end date, plus any days she added for getting back.
export function lastDayAway(range: BlockedRange): Date {
  const end = parseLocalDate(range.endDate!)
  const bufferDays = range.applyReturnBuffer !== false ? (range.returnBufferDays ?? 2) : 0
  if (bufferDays > 0) end.setDate(end.getDate() + bufferDays)
  end.setHours(23, 59, 59, 999)
  return end
}

// The day to say she is back.
export function firstDayBack(range: BlockedRange): Date {
  const day = lastDayAway(range)
  day.setDate(day.getDate() + 1)
  day.setHours(0, 0, 0, 0)
  return day
}

function formatDate(date: Date): string {
  return date.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })
}

// The day she is really back for `range`. Time off can be entered as several blocks (a trip inside
// a holiday, or a second block starting the day the first ends), and the first block's return day
// is then still a day she is away. Keep moving to the next return day until it is a free one.
function firstDayBackFrom(range: BlockedRange, ranges: BlockedRange[]): Date {
  let back = firstDayBack(range)
  for (let moved = true; moved; ) {
    moved = false
    for (const other of ranges) {
      if (!other.startDate || !other.endDate) continue
      if (parseLocalDate(other.startDate) <= back && lastDayAway(other) >= back) {
        back = firstDayBack(other)
        moved = true
      }
    }
  }
  return back
}

/**
 * Returns the active OOO entry (and resolved message) if today falls within
 * any blocked range, or null if Tynnell is currently available.
 */
export function getActiveOoo(ranges: BlockedRange[]): ActiveOoo | null {
  const now = studioToday()

  for (const range of ranges) {
    if (!range.startDate || !range.endDate) continue

    const start = parseLocalDate(range.startDate)
    if (now >= start && now <= lastDayAway(range)) {
      const returnDate = firstDayBackFrom(range, ranges)
      const returnDateStr = formatDate(returnDate)
      // `||`: a message that was typed and then cleared is saved as empty text.
      const message = (
        range.customerMessage ||
        `I am currently away and will be back accepting inquiries on ${returnDateStr}.`
      ).replaceAll('{returnDate}', returnDateStr)

      return { returnDate, message }
    }
  }

  return null
}

export interface BlockedDateResult {
  blocked: true
  message: string
}

/**
 * Checks if a specific date (YYYY-MM-DD string) falls within any blocked range.
 * Used by the contact API route to validate the submitted session date.
 * Returns the resolved customer message if blocked, or null if available.
 */
export function getBlockedDateResult(
  dateStr: string,
  ranges: BlockedRange[],
): BlockedDateResult | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return null

  const submitted = parseLocalDate(dateStr)

  const now = studioToday()

  for (const range of ranges) {
    if (!range.startDate || !range.endDate) continue

    const start = parseLocalDate(range.startDate)
    const lastDay = lastDayAway(range)

    if (lastDay < now) continue

    if (submitted >= start && submitted <= lastDay) {
      const returnDateStr = formatDate(firstDayBackFrom(range, ranges))
      const message = (
        range.customerMessage ||
        'That date is not currently available. Please select a different date or reach out directly.'
      ).replaceAll('{returnDate}', returnDateStr)

      return { blocked: true, message }
    }
  }

  return null
}

/**
 * The banner on the contact page: her away message while she is gone, and an
 * "I will be away" note during the week before. Her own message is written for
 * while she is away, so it is not shown early.
 */
export function getContactNotice(ranges: BlockedRange[]): string | null {
  const active = getActiveOoo(ranges)
  if (active) return active.message

  const now = studioToday()
  const sevenDaysOut = new Date(now)
  sevenDaysOut.setDate(sevenDaysOut.getDate() + 7)

  for (const range of ranges) {
    if (!range.startDate || !range.endDate) continue
    const start = parseLocalDate(range.startDate)
    if (start > now && start <= sevenDaysOut) {
      return `I will be away from ${formatDate(start)} through ${formatDate(parseLocalDate(range.endDate))}. You are still welcome to write, and it would be a pleasure to hear about your plans.`
    }
  }
  return null
}

const LANDING_NOTICE_DAYS = 30

export interface LandingTimeOff {
  /** "December 15, 2026 to January 5, 2027" */
  dates: string
  /** "January 5" */
  lastDay: string
  /** "December 15", only while the time off has not started */
  startsOn?: string
}

/**
 * Time off for the landing page's out of office notice: from a month before it starts through
 * its last day, or null when there is nothing to announce.
 */
export function getLandingTimeOff(ranges: BlockedRange[]): LandingTimeOff | null {
  const today = studioToday()
  const horizon = new Date(today)
  horizon.setDate(horizon.getDate() + LANDING_NOTICE_DAYS)

  const blocks = ranges
    .filter((range) => range.startDate && range.endDate)
    .map((range) => ({ start: parseLocalDate(range.startDate!), end: parseLocalDate(range.endDate!) }))
  const [first] = blocks
    .filter(({ start, end }) => end >= today && start <= horizon)
    .sort((a, b) => a.start.getTime() - b.start.getTime())
  if (!first) return null

  // A block that overlaps this one, or starts the day after it ends, is the same time off.
  const next = { ...first }
  for (let moved = true; moved; ) {
    moved = false
    for (const other of blocks) {
      const dayAfter = new Date(next.end)
      dayAfter.setDate(dayAfter.getDate() + 1)
      if (other.start <= dayAfter && other.end > next.end) {
        next.end = other.end
        moved = true
      }
    }
  }

  const from = formatDate(next.start)
  const to = formatDate(next.end)
  const monthAndDay = (date: Date) => date.toLocaleDateString('en-US', { month: 'long', day: 'numeric' })
  return {
    dates: from === to ? from : `${from} to ${to}`,
    lastDay: monthAndDay(next.end),
    startsOn: next.start > today ? monthAndDay(next.start) : undefined,
  }
}

// An inquiry is answered within 48 hours, a promise that cannot be made this close to time off.
const REPLY_DAYS = 2

/**
 * What the thank-you and the confirmation email say instead of the 48 hour promise: her away
 * message while she is gone, and the dates when she leaves within two days. Null when the
 * promise holds.
 */
export function getReplyNotice(ranges: BlockedRange[]): string | null {
  const active = getActiveOoo(ranges)
  if (active) return active.message

  const today = studioToday()
  const soon = new Date(today)
  soon.setDate(soon.getDate() + REPLY_DAYS)
  const leavesSoon = ranges.some((range) => {
    if (!range.startDate || !range.endDate) return false
    const start = parseLocalDate(range.startDate)
    return start > today && start <= soon
  })
  const timeOff = leavesSoon ? getLandingTimeOff(ranges) : null
  if (!timeOff) return null
  const when = timeOff.dates.includes(' to ') ? `from ${timeOff.dates}` : `on ${timeOff.dates}`
  return `I will be away ${when}. If you do not hear from me before then, I will reply personally once I return.`
}
