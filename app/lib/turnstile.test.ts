import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { verifyTurnstile } from './turnstile'

const original = process.env.TURNSTILE_SECRET_KEY

describe('verifyTurnstile', () => {
  beforeEach(() => {
    process.env.TURNSTILE_SECRET_KEY = 'test-secret'
  })
  afterEach(() => {
    if (original === undefined) delete process.env.TURNSTILE_SECRET_KEY
    else process.env.TURNSTILE_SECRET_KEY = original
    vi.unstubAllGlobals()
  })

  it('refuses with no token, a rejected token, or when Cloudflare cannot be reached', async () => {
    const rejects = vi.fn().mockResolvedValue({ json: () => Promise.resolve({ success: false }) })
    vi.stubGlobal('fetch', rejects)
    expect(await verifyTurnstile('', '1.2.3.4')).toBe(false)
    expect(rejects).not.toHaveBeenCalled()
    expect(await verifyTurnstile('bad-token', '1.2.3.4')).toBe(false)

    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('network down')))
    expect(await verifyTurnstile('some-token', '1.2.3.4')).toBe(false)
  })

  it('asks Cloudflare and passes when it says the token is good', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ json: () => Promise.resolve({ success: true }) })
    vi.stubGlobal('fetch', fetchMock)

    expect(await verifyTurnstile('good-token', '1.2.3.4')).toBe(true)
    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe('https://challenges.cloudflare.com/turnstile/v0/siteverify')
    const sent = new URLSearchParams(init.body)
    expect(sent.get('secret')).toBe('test-secret')
    expect(sent.get('response')).toBe('good-token')
    expect(sent.get('remoteip')).toBe('1.2.3.4')
  })
})
