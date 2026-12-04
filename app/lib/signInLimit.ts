import { APIError, type CollectionBeforeOperationHook } from 'payload'
import { clientIp } from './securityLog'

// Payload locks one account after repeated wrong passwords. This also limits one address, so it
// cannot try account after account, or ask for reset email after reset email.
//
// The limiter is loaded on use: this file is part of the Payload config, which command line tools
// load without the Redis settings.
export const limitSignInTries: CollectionBeforeOperationHook = async ({ operation, req }) => {
  if (operation !== 'login' && operation !== 'forgotPassword') return
  // Only visitors arrive with an address. Scripts and server code do not, and are not counted.
  if (!req.headers?.get('x-forwarded-for')) return

  const { loginRatelimit, passwordResetRatelimit, safeLimit } = await import('@/app/lib/ratelimit')
  // Lets the attempt through if the counter cannot be reached: the account lock still applies,
  // and an outage there must not shut the studio out of its own site.
  const { success } = await safeLimit(operation === 'login' ? loginRatelimit : passwordResetRatelimit, clientIp(req.headers))
  if (!success) throw new APIError('Too many attempts. Please wait a while and try again.', 429, undefined, true)
}
