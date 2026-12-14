import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { studioToday } from '@/app/lib/studioTime'

const sendMock = vi.fn()
const findGlobalMock = vi.fn()
const safeLimitMock = vi.fn()
const createMock = vi.fn()
const updateMock = vi.fn()
const findMock = vi.fn()

vi.mock('resend', () => ({
  Resend: class {
    emails = { send: sendMock }
  },
}))

vi.mock('payload', () => ({
  getPayload: vi.fn().mockResolvedValue({ findGlobal: findGlobalMock, create: createMock, update: updateMock, find: findMock }),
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
const TYNNELL = 'hello@tynnellhollinsphotography.com'

function futureDate(daysFromNow: number): string {
  const d = studioToday()
  d.setDate(d.getDate() + daysFromNow)
  return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-')
}

/** A day as Payload returns a date field: a full ISO timestamp at UTC midnight. */
function payloadDate(daysFromNow: number): string {
  return `${futureDate(daysFromNow)}T00:00:00.000Z`
}

/** What the long contact form posts. A person leaves the hidden `website` field empty. */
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
    website: '',
    ...overrides,
  }
}
const weddingBody = (overrides: Record<string, unknown> = {}) =>
  ({ kind: 'wedding', name: 'Ana Reyes', email: 'ana@example.com', partnerName: 'Sam Ortiz', message: 'We are getting married!', website: '', ...overrides })
const portraitBody = (overrides: Record<string, unknown> = {}) =>
  ({ kind: 'portrait', name: 'Ana Reyes', email: 'ana@example.com', sessionType: 'Maternity', message: 'Hello there', website: '', ...overrides })

function makeRequest(body: Record<string, unknown>, origin: string = ALLOWED_ORIGIN): Request {
  return new Request('https://tynnellhollinsphotography.com/api/contact', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', origin },
    body: JSON.stringify(body),
  })
}

/** Her booking settings, time off and Site Settings, as saved in the studio. */
function herSettings({ booking = {}, blockedRanges = [] as object[], site = null as object | null } = {}) {
  findGlobalMock.mockImplementation(async ({ slug }: { slug: string }) => {
    if (slug === 'booking-settings') return { minLeadTimeHours: 48, maxBookingMonths: 24, ...booking }
    if (slug === 'availability') return { blockedRanges }
    return site
  })
}

const emails = () => sendMock.mock.calls.map((call) => call[0])
const toTynnell = () => emails().find((m) => m.to === TYNNELL)
const confirmation = () => emails().find((m) => m.to !== TYNNELL)

beforeEach(() => {
  vi.clearAllMocks()
  process.env.CONTACT_TO_EMAIL = TYNNELL
  safeLimitMock.mockResolvedValue({ success: true })
  herSettings()
  sendMock.mockResolvedValue({ data: { id: 'email_123' }, error: null })
  createMock.mockResolvedValue({ id: 7 })
})
afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

describe("a visitor's inquiry", () => {
  it('reaches Tynnell, who can reply to the visitor, and the visitor gets a confirmation', async () => {
    const res = await POST(makeRequest(validBody()))

    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ success: true })
    expect(emails().map(({ to, replyTo }) => ({ to, replyTo }))).toEqual([
      { to: TYNNELL, replyTo: 'jane@example.com' },
      { to: 'jane@example.com', replyTo: TYNNELL },
    ])
  })

  it('is never reported as sent when it did not reach her', async () => {
    sendMock.mockResolvedValueOnce({ data: null, error: { message: 'refused' } })
    expect((await POST(makeRequest(validBody()))).status, 'the mail service refused it').toBe(500)

    sendMock.mockRejectedValueOnce(new Error('network failure'))
    expect((await POST(makeRequest(validBody()))).status, 'the mail service could not be reached').toBe(500)

    delete process.env.CONTACT_TO_EMAIL
    expect((await POST(makeRequest(validBody()))).status, 'no address to send it to').toBe(500)
  })

  it('still counts as sent when only the confirmation fails', async () => {
    sendMock
      .mockResolvedValueOnce({ data: { id: 'email_123' }, error: null })
      .mockResolvedValueOnce({ data: null, error: { message: 'refused' } })

    expect((await POST(makeRequest(validBody()))).status).toBe(200)
  })

  it('still reaches her when her settings cannot be read', async () => {
    findGlobalMock.mockRejectedValue(new Error('database down'))

    const res = await POST(makeRequest(validBody()))

    expect(res.status).toBe(200)
    expect(toTynnell()).toBeDefined()
  })

  // The email templates trust their inputs, so this route is all that stands between a form
  // field and a working link or tag in Tynnell's inbox.
  it('cannot put markup in her inbox through any field', async () => {
    const bait = (field: string) => `<a data-from="${field}">`
    const res = await POST(makeRequest(validBody({
      name: bait('name'),
      email: 'a<i>@example.com',
      phone: '<em>5551234567',
      contactPreference: '<b>text</b>',
      sessionType: bait('session'),
      location: bait('location'),
      howHeard: bait('heard'),
      message: bait('message'),
    })))

    expect(res.status).toBe(200)
    expect(toTynnell().html).not.toMatch(/<a data-from|<i>|<b>|<em>/)
    expect(toTynnell().html).toContain('&lt;a data-from=&quot;message&quot;&gt;')
    expect(confirmation().html).not.toContain('data-from')
  })

  it('tells the visitor she is away, in her own words and safely', async () => {
    herSettings({ blockedRanges: [{ startDate: payloadDate(-2), endDate: payloadDate(2), applyReturnBuffer: false, customerMessage: 'Back soon <3 <a href="https://x.example">here</a>' }] })

    const res = await POST(makeRequest(validBody()))

    expect(confirmation().html).toContain('Back soon &lt;3')
    expect(confirmation().html).not.toContain('<a href="https://x.example"')
    // For the thank-you screen, which shows it as plain text.
    expect((await res.json()).awayMessage).toBe('Back soon <3 <a href="https://x.example">here</a>')
  })

  it('tells a visitor who writes the day before her time off, on screen and by email', async () => {
    herSettings({ blockedRanges: [{ startDate: payloadDate(1), endDate: payloadDate(20), applyReturnBuffer: false }] })

    const res = await POST(makeRequest(validBody({ date: futureDate(40) })))

    expect((await res.json()).awayMessage).toContain('I will be away from')
    expect(confirmation().html).not.toContain('48 hours')
  })

  it('is confirmed with the business name and contact email saved in Site Settings', async () => {
    herSettings({ site: { title: 'Rowan Lee Photography', email: 'hi@rowanlee.test' } })

    await POST(makeRequest(validBody()))

    expect(confirmation().html).toContain('Rowan Lee Photography')
    expect(confirmation().html).toContain('mailto:hi@rowanlee.test')
  })
})

// The confirmation goes to whatever address was typed, so it must not carry a stranger's words
// to someone else's inbox.
describe('the confirmation, which goes to whatever address was typed', () => {
  it('greets a real name and names a session type from the form', async () => {
    await POST(makeRequest(validBody({ name: "Mary J. O'Neil-Peña & Sam", sessionType: 'Engagement' })))

    expect(confirmation().subject).toBe("Got your inquiry, Mary J. O'Neil-Peña & Sam!")
    expect(confirmation().html).toContain('Hi Mary J. O&#039;Neil-Peña &amp; Sam,')
    expect(confirmation().html).toContain('<strong>Engagement</strong> session')
  })

  it.each([
    'Account locked, see evil.example',
    'Call 555 123 4567 now',
  ])('leaves out a name that is really a message: %s', async (name) => {
    await POST(makeRequest(validBody({ name })))

    expect(confirmation().subject).toBe('Got your inquiry!')
    expect(confirmation().html).toContain('Hi there,')
    expect(JSON.stringify(confirmation())).not.toMatch(/evil.example|555 123/)
  })

  it('does not send the visitor to a services page with nothing on it', async () => {
    findMock.mockResolvedValue({ docs: [] })
    await POST(makeRequest(validBody()))
    expect(confirmation().html).toContain('/portfolio')
    expect(confirmation().html).not.toContain('/services')

    sendMock.mockClear()
    findMock.mockResolvedValue({ docs: [{ id: 1 }] })
    await POST(makeRequest(validBody()))
    expect(confirmation().html).toContain('/services')
  })

  it('leaves out a session type the form does not offer', async () => {
    await POST(makeRequest(validBody({ sessionType: 'FREE MONEY at evil.example' })))

    expect(confirmation().html).not.toContain('evil.example')
    expect(confirmation().html).toContain('about a session')
  })

  it('stops going to one address after its daily share, while the inquiry still reaches her', async () => {
    safeLimitMock.mockImplementation(async (limiter: { name?: string }) => ({ success: limiter.name !== 'ack' }))

    const res = await POST(makeRequest(validBody()))

    expect(res.status).toBe(200)
    expect(emails().map((m) => m.to)).toEqual([TYNNELL])
  })

  it('counts an address the same whatever its capitals, and never keys on it as typed', async () => {
    await POST(makeRequest(validBody({ email: 'Client@Example.com' })))
    await POST(makeRequest(validBody({ email: 'client@example.com' })))

    const [first, second] = safeLimitMock.mock.calls.filter(([limiter]) => limiter.name === 'ack').map((call) => call[1])
    expect(first).toBe(second)
    expect(first).not.toContain('client')
  })
})

// The forms only ever send text. Anything else would slip past the length limits and reach her
// as an empty name or message.
describe('an inquiry with something other than text in a field', () => {
  it.each([
    ['the name', validBody({ name: ['A'.repeat(5000)] })],
    ['the message', validBody({ message: { text: 'hello' } })],
    ['the place, on the wedding form', weddingBody({ location: ['somewhere'] })],
  ])('is refused, not sent half empty: %s', async (_field, body) => {
    const res = await POST(makeRequest(body))

    expect(res.status).toBe(400)
    expect(sendMock).not.toHaveBeenCalled()
    expect(createMock).not.toHaveBeenCalled()
  })
})

// A subject line is plain text: web escaping would show up in it as written.
describe('subject lines', () => {
  it('write names plainly', async () => {
    await POST(makeRequest(validBody({ name: "Sam O'Neil", sessionType: 'Mom & Me' })))

    expect(emails().map((m) => m.subject)).toEqual([
      "New Inquiry: Mom & Me - Sam O'Neil",
      "Got your inquiry, Sam O'Neil!",
    ])
  })

  it('cannot carry a typed line break', async () => {
    await POST(makeRequest(validBody({ name: 'Sam\r\nExtra' })))

    expect(toTynnell().subject).toBe('New Inquiry: Wedding - Sam Extra')
  })
})

describe('what is turned away', () => {
  const refused = async (body: Record<string, unknown>, status = 400) => {
    const res = await POST(makeRequest(body))
    expect.soft(res.status, JSON.stringify(body).slice(0, 80)).toBe(status)
  }

  it('a form posted from another site', async () => {
    const res = await POST(makeRequest(validBody(), 'https://evil.example.com'))

    expect(res.status).toBe(403)
    expect(sendMock).not.toHaveBeenCalled()
  })

  it('someone sending too many', async () => {
    safeLimitMock.mockResolvedValue({ success: false })

    await refused(validBody(), 429)

    expect(sendMock).not.toHaveBeenCalled()
  })

  it('a bot that fills the hidden field, which is told it worked', async () => {
    const res = await POST(makeRequest(validBody({ website: 'http://spam.example.com' })))

    expect(await res.json()).toEqual({ success: true })
    expect(sendMock).not.toHaveBeenCalled()
    expect(safeLimitMock).not.toHaveBeenCalled()
  })

  it('whoever Cloudflare says is not a person, once the bot check is on', async () => {
    vi.stubEnv('TURNSTILE_SECRET_KEY', 'test-secret')
    vi.stubGlobal('fetch', vi.fn(async (_url: string, init: { body: URLSearchParams }) => ({
      json: async () => ({ success: new URLSearchParams(init.body).get('response') === 'a-persons-token' }),
    })))

    await refused(validBody({ turnstileToken: 'a-bots-token' }))
    expect(sendMock).not.toHaveBeenCalled()

    expect((await POST(makeRequest(validBody({ turnstileToken: 'a-persons-token' })))).status).toBe(200)
  })

  it('a message she could not use or answer', async () => {
    await refused(validBody({ name: '' }))
    await refused(validBody({ email: 'not-an-email' }))
    await refused(validBody({ phone: '123' }))
    await refused(validBody({ message: 'a'.repeat(6000) }))

    expect(sendMock).not.toHaveBeenCalled()
  })

  it('a date with less notice, or further ahead, than she set', async () => {
    herSettings({ booking: { minLeadTimeHours: 240, maxBookingMonths: 2 } })

    await refused(validBody({ date: futureDate(5) }))
    await refused(validBody({ date: futureDate(120) }))
    expect(sendMock).not.toHaveBeenCalled()

    expect((await POST(makeRequest(validBody({ date: futureDate(20) })))).status).toBe(200)
  })

  // Her own message promises a reply, which would read as if the inquiry had gone through.
  it('a date inside her time off, saying plainly that nothing was sent', async () => {
    herSettings({ blockedRanges: [{ startDate: payloadDate(5), endDate: payloadDate(15), applyReturnBuffer: false, customerMessage: 'I will reply once I return.' }] })

    const res = await POST(makeRequest(validBody({ date: futureDate(10) })))

    expect(res.status).toBe(400)
    expect((await res.json()).error).toBe('That date is not available, so your inquiry has not been sent yet. Please choose another date.')
    expect(sendMock).not.toHaveBeenCalled()
  })
})

describe('the shorter wedding and portrait forms', () => {
  it('take a wedding with no phone, contact preference or date', async () => {
    const res = await POST(makeRequest(weddingBody()))

    expect(res.status).toBe(200)
    expect(toTynnell().subject).toBe('New Wedding Inquiry - Ana Reyes')
    expect(toTynnell().html).toContain('Sam Ortiz')
    expect(confirmation().html).not.toContain('undefined')
  })

  it('take a portrait and tell her which session', async () => {
    const res = await POST(makeRequest(portraitBody()))

    expect(res.status).toBe(200)
    expect(toTynnell().subject).toBe('New Portrait Inquiry - Ana Reyes')
    expect(toTynnell().html).toContain('Maternity')
  })

  it('turn away one with something missing or made up', async () => {
    for (const body of [
      weddingBody({ name: '   ' }),
      weddingBody({ partnerName: '' }),
      portraitBody({ sessionType: 'Skydiving' }),
      weddingBody({ kind: 'admin' }),
    ]) {
      expect.soft((await POST(makeRequest(body))).status, JSON.stringify(body)).toBe(400)
    }
    expect(sendMock).not.toHaveBeenCalled()
  })

  it('check a date only when one is given', async () => {
    herSettings({ blockedRanges: [{ startDate: payloadDate(5), endDate: payloadDate(15), applyReturnBuffer: false }] })

    expect((await POST(makeRequest(weddingBody({ date: futureDate(10) })))).status).toBe(400)
    expect(sendMock).not.toHaveBeenCalled()
    expect((await POST(makeRequest(weddingBody({ date: '' })))).status).toBe(200)
  })

  it('never carry a partner name left over from another form', async () => {
    await POST(makeRequest(validBody({ partnerName: 'Sneaky' })))
    await POST(makeRequest(portraitBody({ partnerName: 'Sneaky' })))

    expect(emails().some((m) => m.html.includes('Sneaky'))).toBe(false)
  })
})

describe("the studio's copy of an inquiry", () => {
  it('keeps the answers she asked for, and notes that the email reached her', async () => {
    await POST(makeRequest(weddingBody()))

    expect(createMock.mock.calls[0][0]).toMatchObject({
      collection: 'inquiries',
      data: { name: 'Ana Reyes', email: 'ana@example.com', form: 'Wedding form', details: expect.stringContaining('Partner: Sam Ortiz'), message: 'We are getting married!' },
    })
    expect(updateMock.mock.calls[0][0]).toMatchObject({ collection: 'inquiries', id: 7, data: { emailed: true } })
  })
})

describe('a request that is not a real form post', () => {
  // A hand-made request can send valid JSON that is not an object. It must be turned away
  // with a plain refusal, not crash the server and show up as an error in the logs.
  it('turns away a body of just null without saving or sending anything', async () => {
    const res = await POST(
      new Request('https://tynnellhollinsphotography.com/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', origin: ALLOWED_ORIGIN },
        body: 'null',
      }),
    )

    expect(res.status).toBe(400)
    expect(createMock).not.toHaveBeenCalled()
    expect(sendMock).not.toHaveBeenCalled()
  })
})
