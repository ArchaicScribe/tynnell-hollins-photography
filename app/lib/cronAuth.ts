import { createHash, timingSafeEqual } from 'crypto'
import { clientIp, logSecurity } from './securityLog'

const digest = (value: string) => createHash('sha256').update(value).digest()

// Compared as digests so the time taken says nothing about how much of the secret was right.
export function isCronRequest(request: Request, secret: string): boolean {
  if (timingSafeEqual(digest(request.headers.get('authorization') ?? ''), digest(`Bearer ${secret}`))) return true
  logSecurity('cron-refused', { path: new URL(request.url).pathname, ip: clientIp(request.headers) })
  return false
}
