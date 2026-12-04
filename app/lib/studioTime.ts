/**
 * The studio's own calendar day. The server runs on UTC, but the studio is in Albuquerque, so in
 * the studio's evening it is already "tomorrow" in UTC. Anything that asks "what day is it" for
 * away dates or booking rules must use the studio's day, or it opens and closes a day early.
 * Change the zone here if the studio ever moves.
 */
export const STUDIO_TIME_ZONE = 'America/Denver'

/** The studio's calendar day at `now` as "YYYY-MM-DD". */
export function studioDateString(now: Date = new Date()): string {
  // The en-CA locale formats a date as YYYY-MM-DD.
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: STUDIO_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now)
}

/**
 * Midnight at the start of the studio's calendar day at `now`, built the same way as
 * `parseLocalDate` in availability.ts, so the two can be compared directly.
 */
export function studioToday(now: Date = new Date()): Date {
  const [year, month, day] = studioDateString(now).split('-').map(Number)
  return new Date(year, month - 1, day)
}

/**
 * A moment as the studio's date in words, "June 1, 2026". Blog dates use it, so a post published
 * in the evening is not dated the next day, and server and browser agree.
 */
export function studioLongDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-US', {
    timeZone: STUDIO_TIME_ZONE,
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  })
}
