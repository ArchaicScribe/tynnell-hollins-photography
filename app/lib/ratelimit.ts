import { Ratelimit } from '@upstash/ratelimit'
import { Redis } from '@upstash/redis'
import { clientIp, logSecurity } from './securityLog'

const redis = Redis.fromEnv()

// 5 submissions per IP per hour - contact form
export const contactRatelimit = new Ratelimit({
  redis,
  limiter: Ratelimit.slidingWindow(5, '1 h'),
  prefix: 'rl:contact',
})

// 10 checkout attempts per IP per hour
export const checkoutRatelimit = new Ratelimit({
  redis,
  limiter: Ratelimit.slidingWindow(10, '1 h'),
  prefix: 'rl:checkout',
})

// 3 submissions per IP per hour - coming-soon inquiry form
export const comingSoonRatelimit = new Ratelimit({
  redis,
  limiter: Ratelimit.slidingWindow(3, '1 h'),
  prefix: 'rl:coming-soon',
})

// 3 signups per IP per hour - email signup / freebie form. Low on purpose:
// the freebie sends an email to whatever address is typed in.
export const subscribeRatelimit = new Ratelimit({
  redis,
  limiter: Ratelimit.slidingWindow(3, '1 h'),
  prefix: 'rl:subscribe',
})

// 1 freebie email per recipient address per day, however many IPs ask.
// Keyed on a hash of the address (never the address itself). Stops the
// freebie being used to flood one inbox from a pool of IPs.
export const freebieRecipientRatelimit = new Ratelimit({
  redis,
  limiter: Ratelimit.fixedWindow(1, '24 h'),
  prefix: 'rl:freebie-to',
})

// 3 confirmations per address per day (keyed on a hash). The contact form mails whatever
// address was typed, so one inbox cannot be filled from a pool of IPs.
export const contactAckRatelimit = new Ratelimit({
  redis,
  limiter: Ratelimit.fixedWindow(3, '24 h'),
  prefix: 'rl:contact-ack',
})

// 10 per IP per hour - starting (or picking back up) a client favorites
// list (TYN-13). Each new email creates a row Tynnell sees in her editor.
export const favoritesStartRatelimit = new Ratelimit({
  redis,
  limiter: Ratelimit.slidingWindow(10, '1 h'),
  prefix: 'rl:favorites-start',
})

// 5 per IP per hour - "Send to Tynnell". Every send is an email to her.
export const favoritesSendRatelimit = new Ratelimit({
  redis,
  limiter: Ratelimit.slidingWindow(5, '1 h'),
  prefix: 'rl:favorites-send',
})

// 6 sends per favorites list per hour, however many IPs ask. Unlike the
// limiter above this one is checked through strictLimit, so it fails closed:
// if Redis cannot be reached, no email goes out.
export const favoritesListSendRatelimit = new Ratelimit({
  redis,
  limiter: Ratelimit.slidingWindow(6, '1 h'),
  prefix: 'rl:favorites-send-list',
})

// 10 sign-in tries per IP per 15 minutes, across every account.
export const loginRatelimit = new Ratelimit({
  redis,
  limiter: Ratelimit.slidingWindow(10, '15 m'),
  prefix: 'rl:login',
})

// 5 password reset requests per IP per hour. Every one can send an email.
export const passwordResetRatelimit = new Ratelimit({
  redis,
  limiter: Ratelimit.slidingWindow(5, '1 h'),
  prefix: 'rl:password-reset',
})

/**
 * Extracts the real client IP from the request headers.
 * x-forwarded-for is set by Vercel's edge network.
 * Falls back to a generic key so rate limiting still works
 * even if the header is missing.
 */
export function getClientIp(request: Request): string {
  return clientIp(request.headers as Headers)
}

// The key is the visitor's connection address, a hash, or a record number.
async function count(limiter: Ratelimit, identifier: string): Promise<{ success: boolean }> {
  const result = await limiter.limit(identifier)
  // After five seconds without a reply the library answers "allowed" instead of failing.
  if (result.reason === 'timeout') throw new Error('Redis did not answer in time')
  if (!result.success) {
    logSecurity('rate-limited', { limit: (limiter as unknown as { prefix?: string }).prefix, key: identifier })
  }
  return result
}

/**
 * Like safeLimit, but refuses when Redis cannot be reached. For limits that exist to slow down
 * guessing (an album password): with no counter, the answer is "try again shortly", never "guess
 * as often as you like".
 */
export async function strictLimit(
  limiter: Ratelimit,
  identifier: string,
): Promise<{ success: boolean; unavailable?: boolean }> {
  try {
    return await count(limiter, identifier)
  } catch (e) {
    console.error('[ratelimit] Redis unreachable, refusing:', e)
    return { success: false, unavailable: true }
  }
}

/**
 * Calls limiter.limit() and returns { success: true } if Redis is
 * unreachable rather than crashing the route handler. This keeps
 * forms functional when Upstash has a connectivity issue.
 */
export async function safeLimit(
  limiter: Ratelimit,
  identifier: string,
): Promise<{ success: boolean }> {
  try {
    return await count(limiter, identifier)
  } catch (e) {
    console.error('[ratelimit] Redis unreachable, failing open:', e)
    return { success: true }
  }
}
