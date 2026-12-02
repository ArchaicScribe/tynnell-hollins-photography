import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { studioToday } from '@/app/lib/studioTime'

const sendMock = vi.fn()
const findGlobalMock = vi.fn()
const safeLimitMock = vi.fn()

vi.mock('resend', () => ({
  Resend: class {
    emails = { send: sendMock }
  },
}))

vi.mock('payload', () => ({
  getPayload: vi.fn().mockResolvedValue({ findGlobal: findGlobalMock }),
}))

vi.mock('@payload-config', () => ({ default: {} }))

vi.mock('@/app/lib/ratelimit', () => ({
  contactRatelimit: {},
  contactAckRatelimit: { name: 'ack' },
  getClientIp: vi.fn().mockReturnValue('127.0.0.1'),
  safeLimit: (...args: unknown[]) => safeLimitMock(...args),
}))

const { POST } = await import('./route')

const ALLOWED_ORIGIN = 'https://tynnellhollinsphotography.com'

function futureDate(daysFromNow: number): string {
  const d = studioToday()
  d.setDate(d.getDate() + daysFromNow)
  return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-')
}

/** A day as Payload returns a date field: a full ISO timestamp at UTC midnight. */
function payloadDate(daysFromNow: number): string {
  return `${futureDate(daysFromNow)}T00:00:00.000Z`
}

function validBody(overrides: Record<string, unknown> = {}) {
  return {
    name: 'Jane Doe',
    email: 'jane@example.com',
    phone: '555-123-4567',
    contactPreference: 'Email',
    sessionType: 'Wedding',
    date: futureDate(10),
    location: 'Albuquerque, NM',
    message: 'We would love to book a session!',
    howHeard: 'Instagram',
    ...overrides,
  }
}

function makeRequest(body: Record<string, unknown>, origin: string | null = ALLOWED_ORIGIN): Request {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' }
  if (origin) headers.origin = origin
  return new Request('https://tynnellhollinsphotography.com/api/contact', {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
  })
}

beforeEach(() => {
  vi.clearAllMocks()
  process.env.CONTACT_TO_EMAIL = 'hello@tynnellhollinsphotography.com'
  safeLimitMock.mockResolvedValue({ success: true })
  findGlobalMock.mockImplementation(({ slug }: { slug: string }) => {
    if (slug === 'booking-settings') return Promise.resolve({ minLeadTimeHours: 48, maxBookingMonths: 24 })
    if (slug === 'availability') return Promise.resolve({ blockedRanges: [] })
    return Promise.resolve(null)
  })
  sendMock.mockResolvedValue({ data: { id: 'email_123' }, error: null })
})

describe('POST /api/contact - happy paths', () => {
  it('sends both emails and returns success for a valid submission', async () => {
    const res = await POST(makeRequest(validBody()))
    const json = await res.json()

    expect(res.status).toBe(200)
    expect(json).toEqual({ success: true })
    expect(sendMock).toHaveBeenCalledTimes(2)
  })

  it('includes the OOO message in the acknowledgment email during an active OOO period', async () => {
    findGlobalMock.mockImplementation(({ slug }: { slug: string }) => {
      if (slug === 'booking-settings') return Promise.resolve({ minLeadTimeHours: 48, maxBookingMonths: 24 })
      if (slug === 'availability') {
        const start = payloadDate(-2)
        const end = payloadDate(2)
        return Promise.resolve({
          blockedRanges: [{ startDate: start, endDate: end, applyReturnBuffer: false, customerMessage: 'Away until {returnDate}.' }],
        })
      }
      return Promise.resolve(null)
    })

    const res = await POST(makeRequest(validBody({ date: futureDate(10) })))
    expect(res.status).toBe(200)

    const ackCall = sendMock.mock.calls.find(call => call[0].subject.startsWith('Got your inquiry'))
    expect(ackCall?.[0].html).toContain('Away until')
  })

  it('sends the inquiry to Tynnell and the acknowledgment to the submitter', async () => {
    await POST(makeRequest(validBody({ email: 'client@example.com' })))

    const recipients = sendMock.mock.calls.map(call => ({ to: call[0].to, replyTo: call[0].replyTo }))
    expect(recipients).toEqual(expect.arrayContaining([
      { to: 'hello@tynnellhollinsphotography.com', replyTo: 'client@example.com' },
      { to: 'client@example.com', replyTo: 'hello@tynnellhollinsphotography.com' },
    ]))
  })

  it('escapes submitted text before it is placed in either email', async () => {
    // emails.ts trusts its inputs ("must already be HTML-escaped by the
    // caller"), so this route is the only thing standing between a form
    // field and raw HTML in Tynnell's inbox.
    await POST(makeRequest(validBody({
      name: '<img src=x onerror=alert(1)>',
      message: '<script>alert(1)</script>',
      location: '<b>Taos</b>',
    })))

    const [inquiry, ack] = ['New Inquiry', 'Got your inquiry'].map(prefix =>
      sendMock.mock.calls.find(call => call[0].subject.startsWith(prefix))![0].html as string,
    )
    expect(inquiry).not.toContain('<script>')
    expect(inquiry).not.toContain('<img src=x')
    expect(inquiry).not.toContain('<b>Taos</b>')
    expect(inquiry).toContain('&lt;script&gt;alert(1)&lt;/script&gt;')
    // Not a name, so the confirmation does not repeat it at all.
    expect(ack).not.toContain('<img src=x')
    expect(ack).not.toContain('onerror')
  })

  it('escapes the away message before it goes into the confirmation', async () => {
    findGlobalMock.mockImplementation(({ slug }: { slug: string }) => Promise.resolve(
      slug === 'availability'
        ? { blockedRanges: [{ startDate: payloadDate(-2), endDate: payloadDate(2), applyReturnBuffer: false, customerMessage: 'Back soon <3 <a href="https://x.example">here</a>' }] }
        : { minLeadTimeHours: 48, maxBookingMonths: 24 },
    ))

    await POST(makeRequest(validBody()))

    const ack = sendMock.mock.calls.find(call => call[0].subject.startsWith('Got your inquiry'))![0].html
    expect(ack).toContain('Back soon &lt;3')
    expect(ack).not.toContain('<a href="https://x.example"')
  })
})

// The confirmation goes to whatever address was typed, so it must not carry a stranger's words
// to someone else's inbox.
describe('POST /api/contact - what the confirmation repeats', () => {
  const confirmation = () => sendMock.mock.calls.map(c => c[0]).find(m => m.subject.startsWith('Got your inquiry'))

  it('greets a real name and names a session type from the form', async () => {
    await POST(makeRequest(validBody({ name: "Mary J. O'Neil-Peña & Sam", sessionType: 'Engagement' })))

    expect(confirmation().subject).toBe("Got your inquiry, Mary J. O'Neil-Peña & Sam!")
    expect(confirmation().html).toContain('Hi Mary J. O&#039;Neil-Peña &amp; Sam,')
    expect(confirmation().html).toContain('<strong>Engagement</strong> session')
  })

  it.each([
    'Account locked, see evil.example',
    'Go to https://evil.example/x',
    'Call 555 123 4567 now',
    'me@evil.example',
  ])('leaves out a name that is really a message: %s', async (name) => {
    await POST(makeRequest(validBody({ name })))

    expect(confirmation().subject).toBe('Got your inquiry!')
    expect(confirmation().html).toContain('Hi there,')
    expect(JSON.stringify(confirmation())).not.toMatch(/evil.example|555 123/)
  })

  it('leaves out a session type the form does not offer', async () => {
    await POST(makeRequest(validBody({ sessionType: 'FREE MONEY at evil.example' })))

    expect(confirmation().html).not.toContain('evil.example')
    expect(confirmation().html).toContain('about a session')
  })

  it('stops confirming to one address after its daily share, but still delivers the inquiry', async () => {
    safeLimitMock.mockImplementation(async (limiter: { name?: string }) => ({ success: limiter.name !== 'ack' }))

    const res = await POST(makeRequest(validBody()))

    expect(res.status).toBe(200)
    expect(sendMock).toHaveBeenCalledTimes(1)
    expect(sendMock.mock.calls[0][0].subject).toContain('New Inquiry')
  })

  it('keys that limit on a hash, never the address itself', async () => {
    await POST(makeRequest(validBody({ email: 'Client@Example.com' })))

    const key = safeLimitMock.mock.calls.find(([limiter]) => limiter.name === 'ack')![1]
    expect(key).toMatch(/^[0-9a-f]{64}$/)
  })
})

describe('POST /api/contact - sad paths', () => {
  it('rejects a request with a missing or disallowed origin', async () => {
    const res = await POST(makeRequest(validBody(), 'https://evil.example.com'))
    expect(res.status).toBe(403)
    expect(sendMock).not.toHaveBeenCalled()
  })

  it('rejects a request with no origin header at all', async () => {
    const res = await POST(makeRequest(validBody(), null))
    expect(res.status).toBe(403)
  })

  it('returns 429 when rate limited', async () => {
    safeLimitMock.mockResolvedValue({ success: false })
    const res = await POST(makeRequest(validBody()))
    expect(res.status).toBe(429)
    expect(sendMock).not.toHaveBeenCalled()
  })

  it('rejects a submission missing required fields', async () => {
    const res = await POST(makeRequest(validBody({ name: '' })))
    expect(res.status).toBe(400)
  })

  it('rejects a field that exceeds its maximum length', async () => {
    const res = await POST(makeRequest(validBody({ message: 'a'.repeat(6000) })))
    expect(res.status).toBe(400)
  })

  it('rejects an invalid email address', async () => {
    const res = await POST(makeRequest(validBody({ email: 'not-an-email' })))
    expect(res.status).toBe(400)
  })

  it('rejects an invalid phone number', async () => {
    const res = await POST(makeRequest(validBody({ phone: '123' })))
    expect(res.status).toBe(400)
  })

  it('rejects a date before the minimum lead time', async () => {
    const res = await POST(makeRequest(validBody({ date: futureDate(1) })))
    expect(res.status).toBe(400)
  })

  it('rejects a date that falls within a blocked range', async () => {
    findGlobalMock.mockImplementation(({ slug }: { slug: string }) => {
      if (slug === 'booking-settings') return Promise.resolve({ minLeadTimeHours: 48, maxBookingMonths: 24 })
      if (slug === 'availability') {
        return Promise.resolve({
          blockedRanges: [{ startDate: payloadDate(5), endDate: payloadDate(15), applyReturnBuffer: false }],
        })
      }
      return Promise.resolve(null)
    })

    const res = await POST(makeRequest(validBody({ date: futureDate(10) })))
    expect(res.status).toBe(400)
    expect(sendMock).not.toHaveBeenCalled()
  })

  it('returns 500 when CONTACT_TO_EMAIL is not configured', async () => {
    delete process.env.CONTACT_TO_EMAIL
    const res = await POST(makeRequest(validBody()))
    expect(res.status).toBe(500)
  })

  it('returns 500 when the inquiry email fails to send', async () => {
    sendMock.mockResolvedValueOnce({ data: null, error: { message: 'Resend API error' } })
    const res = await POST(makeRequest(validBody()))
    expect(res.status).toBe(500)
  })

  it('still returns success when only the acknowledgment email fails (non-fatal)', async () => {
    sendMock
      .mockResolvedValueOnce({ data: { id: 'email_123' }, error: null })
      .mockResolvedValueOnce({ data: null, error: { message: 'Resend API error' } })
    const res = await POST(makeRequest(validBody()))
    expect(res.status).toBe(200)
  })

  it('returns 500 when an unexpected error is thrown', async () => {
    sendMock.mockRejectedValueOnce(new Error('network failure'))
    const res = await POST(makeRequest(validBody()))
    expect(res.status).toBe(500)
  })
})

describe('POST /api/contact - honeypot (TYN-357)', () => {
  it('silently accepts and drops a submission with the honeypot field filled in', async () => {
    const res = await POST(makeRequest(validBody({ website: 'http://spam.example.com' })))
    const json = await res.json()

    expect(res.status).toBe(200)
    expect(json).toEqual({ success: true })
    expect(sendMock).not.toHaveBeenCalled()
    expect(safeLimitMock).not.toHaveBeenCalled()
  })

  it('proceeds normally when the honeypot field is empty', async () => {
    const res = await POST(makeRequest(validBody({ website: '' })))
    expect(res.status).toBe(200)
    expect(sendMock).toHaveBeenCalledTimes(2)
  })
})

describe('POST /api/contact - Turnstile (TYN-357)', () => {
  const originalSecret = process.env.TURNSTILE_SECRET_KEY

  afterEach(() => {
    if (originalSecret === undefined) delete process.env.TURNSTILE_SECRET_KEY
    else process.env.TURNSTILE_SECRET_KEY = originalSecret
    vi.unstubAllGlobals()
  })

  it('skips verification entirely when no secret key is configured', async () => {
    delete process.env.TURNSTILE_SECRET_KEY
    const res = await POST(makeRequest(validBody()))
    expect(res.status).toBe(200)
  })

  it('rejects a submission missing a token when a secret key is configured', async () => {
    process.env.TURNSTILE_SECRET_KEY = 'test-secret'
    const res = await POST(makeRequest(validBody({ turnstileToken: '' })))
    expect(res.status).toBe(400)
    expect(sendMock).not.toHaveBeenCalled()
  })

  it('rejects a submission when Cloudflare reports the token as invalid', async () => {
    process.env.TURNSTILE_SECRET_KEY = 'test-secret'
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ json: () => Promise.resolve({ success: false }) }))
    const res = await POST(makeRequest(validBody({ turnstileToken: 'bad-token' })))
    expect(res.status).toBe(400)
    expect(sendMock).not.toHaveBeenCalled()
  })

  it('proceeds when Cloudflare confirms the token is valid', async () => {
    process.env.TURNSTILE_SECRET_KEY = 'test-secret'
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ json: () => Promise.resolve({ success: true }) }))
    const res = await POST(makeRequest(validBody({ turnstileToken: 'good-token' })))
    expect(res.status).toBe(200)
    expect(sendMock).toHaveBeenCalledTimes(2)
  })

  it('returns 400 when the Cloudflare verification request itself fails', async () => {
    process.env.TURNSTILE_SECRET_KEY = 'test-secret'
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('network down')))
    const res = await POST(makeRequest(validBody({ turnstileToken: 'some-token' })))
    expect(res.status).toBe(400)
    expect(sendMock).not.toHaveBeenCalled()
  })
})

describe('POST /api/contact - wedding and portrait inquiry kinds', () => {
  const originalSecret = process.env.TURNSTILE_SECRET_KEY

  afterEach(() => {
    if (originalSecret === undefined) delete process.env.TURNSTILE_SECRET_KEY
    else process.env.TURNSTILE_SECRET_KEY = originalSecret
    vi.unstubAllGlobals()
  })

  function weddingBody(overrides: Record<string, unknown> = {}) {
    return { kind: 'wedding', name: 'Ana Reyes', email: 'ana@example.com', partnerName: 'Sam Ortiz', message: 'We are getting married!', ...overrides }
  }
  function portraitBody(overrides: Record<string, unknown> = {}) {
    return { kind: 'portrait', name: 'Ana Reyes', email: 'ana@example.com', sessionType: 'Maternity', message: 'Hello there', ...overrides }
  }

  it('accepts a wedding with no phone, no contact preference and no date, and sends both emails', async () => {
    const res = await POST(makeRequest(weddingBody()))

    expect(res.status).toBe(200)
    expect(sendMock).toHaveBeenCalledTimes(2)
    const inquiry = sendMock.mock.calls[0][0]
    expect(inquiry.subject).toBe('New Wedding Inquiry - Ana Reyes')
    expect(inquiry.html).toContain('Sam Ortiz')
    expect(sendMock.mock.calls[1][0].html).not.toContain('undefined')
  })

  it('accepts a portrait and shows the chosen session in the email', async () => {
    const res = await POST(makeRequest(portraitBody()))

    expect(res.status).toBe(200)
    const inquiry = sendMock.mock.calls[0][0]
    expect(inquiry.subject).toBe('New Portrait Inquiry - Ana Reyes')
    expect(inquiry.html).toContain('Maternity')
  })

  it('rejects a bad email, a missing partner name, an unknown session and an unknown kind', async () => {
    for (const body of [
      weddingBody({ email: 'not-an-email' }),
      weddingBody({ partnerName: '' }),
      portraitBody({ sessionType: 'Other' }),
      weddingBody({ kind: 'admin' }),
    ]) {
      const res = await POST(makeRequest(body))
      expect(res.status).toBe(400)
    }
    expect(sendMock).not.toHaveBeenCalled()
  })

  it('still silently drops a honeypot submission', async () => {
    const res = await POST(makeRequest(weddingBody({ website: 'http://spam.example' })))

    expect(res.status).toBe(200)
    expect(sendMock).not.toHaveBeenCalled()
  })

  it('still rate limits', async () => {
    safeLimitMock.mockResolvedValue({ success: false })
    const res = await POST(makeRequest(weddingBody()))

    expect(res.status).toBe(429)
    expect(sendMock).not.toHaveBeenCalled()
  })

  it('still rejects a failed Turnstile check', async () => {
    process.env.TURNSTILE_SECRET_KEY = 'test-secret'
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ json: () => Promise.resolve({ success: false }) }))
    const res = await POST(makeRequest(weddingBody({ turnstileToken: 'bad' })))

    expect(res.status).toBe(400)
    expect(sendMock).not.toHaveBeenCalled()
  })

  it('refuses a date inside a blocked range', async () => {
    findGlobalMock.mockImplementation(({ slug }: { slug: string }) => {
      if (slug === 'booking-settings') return Promise.resolve({ minLeadTimeHours: 48, maxBookingMonths: 24 })
      if (slug === 'availability') return Promise.resolve({ blockedRanges: [{ startDate: payloadDate(5), endDate: payloadDate(15), applyReturnBuffer: false }] })
      return Promise.resolve(null)
    })
    const res = await POST(makeRequest(weddingBody({ date: futureDate(10) })))

    expect(res.status).toBe(400)
    expect(sendMock).not.toHaveBeenCalled()
  })

  it('does not date-check a blank date, even when a range is blocked', async () => {
    findGlobalMock.mockImplementation(({ slug }: { slug: string }) => {
      if (slug === 'booking-settings') return Promise.resolve({ minLeadTimeHours: 48, maxBookingMonths: 24 })
      if (slug === 'availability') return Promise.resolve({ blockedRanges: [{ startDate: payloadDate(5), endDate: payloadDate(15), applyReturnBuffer: false }] })
      return Promise.resolve(null)
    })
    const res = await POST(makeRequest(weddingBody({ date: '' })))

    expect(res.status).toBe(200)
  })

  it('rejects a date that is too soon, like the general form', async () => {
    const res = await POST(makeRequest(weddingBody({ date: futureDate(0) })))

    expect(res.status).toBe(400)
  })

  it('rejects an over-long partner name', async () => {
    const res = await POST(makeRequest(weddingBody({ partnerName: 'x'.repeat(101) })))

    expect(res.status).toBe(400)
  })

  it('leaves the general form (no kind) requiring a phone number as before', async () => {
    const res = await POST(makeRequest(validBody({ phone: '' })))

    expect(res.status).toBe(400)
  })
})

describe('POST /api/contact - partner name only belongs to wedding inquiries', () => {
  it('leaves a partner name out of the email for the general form and a portrait inquiry', async () => {
    await POST(makeRequest(validBody({ partnerName: 'Sneaky' })))
    await POST(makeRequest({ kind: 'portrait', name: 'Ana', email: 'ana@example.com', sessionType: 'Family', message: 'Hi', partnerName: 'Sneaky' }))

    expect(sendMock.mock.calls[0][0].html).not.toContain('Sneaky')
    expect(sendMock.mock.calls[2][0].html).not.toContain('Sneaky')
  })
})

describe('POST /api/contact - subject lines', () => {
  // A subject line is plain text: web escaping would show up in it as written.
  it('writes names plainly in both subjects', async () => {
    await POST(makeRequest(validBody({ name: "Sam O'Neil", sessionType: 'Mom & Me' })))

    expect(sendMock.mock.calls.map((call) => call[0].subject)).toEqual([
      "New Inquiry: Mom & Me - Sam O'Neil",
      "Got your inquiry, Sam O'Neil!",
    ])
  })

  it('keeps a typed line break out of the subject', async () => {
    await POST(makeRequest(validBody({ name: 'Sam\r\nExtra' })))

    expect(sendMock.mock.calls[0][0].subject).toBe('New Inquiry: Wedding - Sam Extra')
  })
})

describe('POST /api/contact - business details in the client email', () => {
  it('uses the name and contact email saved in Site Settings', async () => {
    findGlobalMock.mockImplementation(({ slug }: { slug: string }) => {
      if (slug === 'booking-settings') return Promise.resolve({ minLeadTimeHours: 48, maxBookingMonths: 24 })
      if (slug === 'availability') return Promise.resolve({ blockedRanges: [] })
      if (slug === 'site-config') return Promise.resolve({ title: 'Rowan Lee Photography', email: 'hi@rowanlee.test', instagramUrl: 'https://instagram.com/rowanlee', footerLocation: 'Santa Fe' })
      return Promise.resolve(null)
    })

    await POST(makeRequest(validBody()))

    const toClient = sendMock.mock.calls.map((call) => call[0]).find((message) => message.to === 'jane@example.com')
    expect(toClient.html).toContain('Rowan Lee Photography')
    expect(toClient.html).toContain('mailto:hi@rowanlee.test')
  })
})
