import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

process.env.CONTACT_TO_EMAIL = 'hello@tynnellhollinsphotography.com'

const send = vi.fn().mockResolvedValue({ data: { id: 'x' }, error: null })
vi.mock('resend', () => ({ Resend: class { emails = { send } } }))
vi.mock('@/app/lib/ratelimit', () => ({
  comingSoonRatelimit: {},
  getClientIp: () => '127.0.0.1',
  safeLimit: async () => ({ success: true }),
}))

const { POST } = await import('./route')

describe('POST /api/coming-soon-inquiry', () => {
  it('keeps the visitor email address out of the logs', async () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => {})

    await POST(
      new Request('https://tynnellhollinsphotography.com/api/coming-soon-inquiry', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', origin: 'https://tynnellhollinsphotography.com' },
        body: JSON.stringify({ name: 'Sam', email: 'private.person@example.com', message: 'Hello' }),
      }),
    )

    expect(JSON.stringify(log.mock.calls)).not.toContain('private.person')
    log.mockRestore()
    send.mockClear()
  })

  // A subject line is plain text: web escaping would show up in it as written.
  it('writes the name plainly in the subject and safely in the message', async () => {
    const res = await POST(
      new Request('https://tynnellhollinsphotography.com/api/coming-soon-inquiry', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', origin: 'https://tynnellhollinsphotography.com' },
        body: JSON.stringify({ name: "Sam O'Neil\r\n<b>", email: 'sam@example.com', message: 'Hello' }),
      }),
    )

    expect(res.status).toBe(200)
    const [message] = send.mock.calls[0]
    expect(message.subject).toBe("Pre-Launch Inquiry from Sam O'Neil <b>")
    expect(message.html).toContain('Sam O&#039;Neil')
    expect(message.html).not.toContain('<b>')
  })

  // Both are copied into the email, so neither may carry a wall of text into it.
  it('refuses an oversized phone or event date', async () => {
    send.mockClear()
    const padding = 'a'.repeat(5000)

    for (const extra of [{ phone: `555-123-4567 ${padding}` }, { eventDate: `2027-06-14 ${padding}` }]) {
      const res = await POST(
        new Request('https://tynnellhollinsphotography.com/api/coming-soon-inquiry', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', origin: 'https://tynnellhollinsphotography.com' },
          body: JSON.stringify({ name: 'Sam', email: 'sam@example.com', message: 'Hello', ...extra }),
        }),
      )
      expect.soft(res.status, Object.keys(extra)[0]).toBe(400)
    }
    expect(send).not.toHaveBeenCalled()
  })
})

// Same bot checks as the contact form (TYN-357): this form is open to everyone while the
// site is in Coming Soon, and every message is an email to Tynnell.
describe('POST /api/coming-soon-inquiry bot checks', () => {
  const post = (extra: Record<string, unknown> = {}) =>
    POST(
      new Request('https://tynnellhollinsphotography.com/api/coming-soon-inquiry', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', origin: 'https://tynnellhollinsphotography.com' },
        body: JSON.stringify({ name: 'Sam', email: 'sam@example.com', message: 'Hello', ...extra }),
      }),
    )

  beforeEach(() => {
    send.mockClear()
  })
  afterEach(() => {
    vi.unstubAllEnvs()
    vi.unstubAllGlobals()
  })

  it('quietly drops a submission that filled the hidden field, without sending an email', async () => {
    const res = await post({ website: 'http://spam.example' })

    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ success: true })
    expect(send).not.toHaveBeenCalled()
  })

  it('still sends when the hidden field is empty', async () => {
    expect((await post({ website: '' })).status).toBe(200)
    expect(send).toHaveBeenCalledTimes(1)
  })

  it('lets everything through while no Turnstile secret is set', async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)

    expect((await post()).status).toBe(200)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('refuses a message with no verification once a Turnstile secret is set', async () => {
    vi.stubEnv('TURNSTILE_SECRET_KEY', 'secret')

    const res = await post()

    expect(res.status).toBe(400)
    expect((await res.json()).error).toMatch(/verification failed/i)
    expect(send).not.toHaveBeenCalled()
  })

  it('refuses a token Cloudflare rejects, and sends one it accepts', async () => {
    vi.stubEnv('TURNSTILE_SECRET_KEY', 'secret')
    const verdict = vi.fn().mockResolvedValueOnce({ json: async () => ({ success: false }) }).mockResolvedValueOnce({ json: async () => ({ success: true }) })
    vi.stubGlobal('fetch', verdict)

    expect((await post({ turnstileToken: 'bad' })).status).toBe(400)
    expect(send).not.toHaveBeenCalled()
    expect((await post({ turnstileToken: 'good' })).status).toBe(200)
    expect(send).toHaveBeenCalledTimes(1)
  })

  it('does not ask Cloudflare about a message that is invalid anyway', async () => {
    vi.stubEnv('TURNSTILE_SECRET_KEY', 'secret')
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)

    expect((await post({ email: 'not-an-email', turnstileToken: 'x' })).status).toBe(400)
    expect(fetchMock).not.toHaveBeenCalled()
  })
})
