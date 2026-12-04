import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

// The places outside Payload where something is turned away must leave a record.

const limit = vi.fn()
vi.mock('@upstash/ratelimit', () => {
  class Ratelimit {
    static slidingWindow() { return {} }
    static fixedWindow() { return {} }
    prefix: string
    constructor(options: { prefix: string }) { this.prefix = options.prefix }
    limit = limit
  }
  return { Ratelimit }
})
vi.mock('@upstash/redis', () => ({ Redis: { fromEnv: () => ({}) } }))

const { contactRatelimit, safeLimit, strictLimit } = await import('./ratelimit')
const { verifyTurnstile } = await import('./turnstile')
const { isCronRequest } = await import('./cronAuth')

const warn = vi.fn()
const events = () => warn.mock.calls.map(([line]) => JSON.parse(String(line).replace('[security] ', '')))

beforeEach(() => {
  warn.mockReset()
  limit.mockReset()
  vi.spyOn(console, 'warn').mockImplementation(warn)
})
afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

describe('rate limits', () => {
  it.each([safeLimit, strictLimit])('record who hit which limit (%o)', async (check) => {
    limit.mockResolvedValue({ success: false })

    await check(contactRatelimit, '203.0.113.9')

    expect(events()).toEqual([{ event: 'rate-limited', limit: 'rl:contact', key: '203.0.113.9' }])
  })

  // The counter lives in an outside service that can be down or deleted.
  // After five seconds without a reply the counter library answers "allowed" on its own.
  it.each([
    ['cannot be reached', () => limit.mockRejectedValue(new Error('redis down'))],
    ['does not answer in time', () => limit.mockResolvedValue({ success: true, reason: 'timeout' })],
  ])('let inquiries through, but not password guessing, when the counter %s', async (_case, breakCounter) => {
    breakCounter()
    vi.spyOn(console, 'error').mockImplementation(() => {})

    expect(await safeLimit(contactRatelimit, '203.0.113.9')).toEqual({ success: true })
    expect(await strictLimit(contactRatelimit, '203.0.113.9')).toEqual({ success: false, unavailable: true })
  })
})

describe('bot check', () => {
  it('records a request it turned away', async () => {
    vi.stubEnv('TURNSTILE_SECRET_KEY', 'test-secret')
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ json: async () => ({ success: false }) }))

    await verifyTurnstile('', '203.0.113.9')
    await verifyTurnstile('bad-token', '203.0.113.9')

    expect(events()).toEqual([
      { event: 'bot-check-refused', reason: 'no-token', ip: '203.0.113.9' },
      { event: 'bot-check-refused', reason: 'rejected', ip: '203.0.113.9' },
    ])
  })
})

describe('bot check with no key', () => {
  it('says so on the live site, and lets the request through', async () => {
    vi.stubEnv('TURNSTILE_SECRET_KEY', '')
    vi.stubEnv('NODE_ENV', 'production')

    expect(await verifyTurnstile('anything', '203.0.113.9')).toBe(true)
    expect(events()).toEqual([{ event: 'bot-check-off', ip: '203.0.113.9' }])
  })
})

describe('scheduled job sign-in', () => {
  const request = (authorization?: string) =>
    new Request('https://example.test/api/cron/job', { headers: authorization ? { authorization } : {} })

  it('lets in only the exact secret', () => {
    expect(isCronRequest(request('Bearer cron-secret'), 'cron-secret')).toBe(true)
    expect(warn).not.toHaveBeenCalled()
  })

  it.each([undefined, 'Bearer wrong', 'Bearer cron-secre', 'cron-secret'])('turns away and records %s', (authorization) => {
    expect(isCronRequest(request(authorization), 'cron-secret')).toBe(false)
    expect(events()).toEqual([{ event: 'cron-refused', path: '/api/cron/job', ip: 'unknown' }])
  })
})
