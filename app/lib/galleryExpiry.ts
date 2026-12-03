/**
 * A gallery's expiresAt is a date-only value (midnight UTC of the chosen day). The gallery stays
 * available through the whole of that day in the studio's time zone: "available through July 20",
 * not until July 20 begins, and not until the server's day ends in the studio's early evening.
 */

import { studioDateString } from './studioTime'

// The chosen day as "YYYY-MM-DD", or null when unset or invalid.
function expiryDay(expiresAt: string | null | undefined): string | null {
  if (!expiresAt) return null
  const date = new Date(expiresAt)
  return Number.isNaN(date.getTime()) ? null : date.toISOString().slice(0, 10)
}

export function isGalleryExpired(expiresAt: string | null | undefined): boolean {
  const day = expiryDay(expiresAt)
  return day !== null && studioDateString() > day
}

const MS_PER_DAY = 1000 * 60 * 60 * 24

/**
 * Whole calendar days between today and expiresAt (0 on the expiry date itself, regardless of
 * time of day; negative once it has passed), for the "remind N days before" cron window.
 * Returns null if expiresAt is unset or invalid.
 */
export function daysUntilExpiry(expiresAt: string | null | undefined): number | null {
  const day = expiryDay(expiresAt)
  if (day === null) return null
  return Math.round((Date.parse(day) - Date.parse(studioDateString())) / MS_PER_DAY)
}
