import { describe, it, expect, vi, beforeEach } from 'vitest'
import { NextRequest } from 'next/server'

// Someone guessing an album password is only slowed down while the guess counter works.

const limit = vi.fn()
vi.mock('@upstash/ratelimit', () => {
  class Ratelimit {
    static slidingWindow() { return {} }
    static fixedWindow() { return {} }
    limit = limit
  }
  return { Ratelimit }
})
vi.mock('@upstash/redis', () => ({ Redis: { fromEnv: () => ({}) } }))
const find = vi.fn()
vi.mock('payload', () => ({ getPayload: async () => ({ find }) }))
vi.mock('@payload-config', () => ({ default: {} }))

const { POST } = await import('./route')

const attempt = (password: string) =>
  POST(new NextRequest('https://example.com/api/gallery-auth', { method: 'POST', body: JSON.stringify({ slug: 'album', password }) }))

beforeEach(() => {
  limit.mockReset()
  find.mockReset()
  vi.stubEnv('PAYLOAD_SECRET', 'secret')
  find.mockResolvedValue({ docs: [{ slug: 'album', isPasswordProtected: true, password: 'open-sesame' }] })
})

describe('album password attempts', () => {
  it('are refused when the guess counter cannot be reached', async () => {
    limit.mockRejectedValue(new Error('redis down'))

    const res = await attempt('open-sesame')

    expect(res.status).toBe(503)
    expect(res.headers.get('set-cookie')).toBeNull()
    expect(find).not.toHaveBeenCalled()
  })

  it('are refused after too many guesses', async () => {
    limit.mockResolvedValue({ success: false })

    expect((await attempt('open-sesame')).status).toBe(429)
  })

  it('are recorded when the password is wrong, without the password', async () => {
    limit.mockResolvedValue({ success: true })
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})

    await attempt('hunter2-guess')

    expect(warn).toHaveBeenCalledWith('[security] {"event":"album-password-refused","slug":"album","ip":"unknown"}')
    warn.mockRestore()
  })

  it('work normally when the counter is up', async () => {
    limit.mockResolvedValue({ success: true })

    const res = await attempt('open-sesame')

    expect(res.status).toBe(200)
    expect(res.headers.get('set-cookie')).toContain('gauth_album=')
    // Page scripts cannot read it, so a bad script cannot carry it off.
    expect(res.headers.get('set-cookie')).toContain('HttpOnly')
    expect((await attempt('wrong')).status).toBe(401)
  })
})
