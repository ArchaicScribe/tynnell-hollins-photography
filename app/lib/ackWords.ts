import { PORTRAIT_SESSIONS, SESSION_TYPES } from '@/app/lib/inquiry'

// The confirmation email goes to whatever address was typed into the form, so it repeats only
// words that cannot be a message to a stranger.

// Letters in any language, spaces, apostrophes, commas, "&", hyphens, and a full stop that ends
// a word ("Jr." or "J."). No digits, "@", slashes or "site.com".
const NAME = /^(?:[\p{L}\p{M}'\u2019 ,&-]|\.(?=\s|$)){1,60}$/u

export function ackName(name: string): string {
  const trimmed = name.trim()
  return NAME.test(trimmed) ? trimmed : ''
}

export function ackSessionType(sessionType: string): string {
  const offered: readonly string[] = [...SESSION_TYPES, ...PORTRAIT_SESSIONS]
  return offered.includes(sessionType) ? sessionType : ''
}
