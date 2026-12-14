import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

// The one form the public can use while the site is in Coming Soon. Every message it takes is
// an email to Tynnell, and a confirmation to whoever wrote it.

const send = vi.fn()
const safeLimit = vi.fn()
vi.mock('resend', () => ({ Resend: class { emails = { send } } }))
vi.mock('@/app/lib/ratelimit', () => ({
  comingSoonRatelimit: {},
  contactAckRatelimit: { name: 'confirmations' },
  getClientIp: () => '127.0.0.1',
  safeLimit: (...args: unknown[]) => safeLimit(...args),
}))

// A stand-in for the database that remembers the studio's copies.
const saved: Record<string, unknown>[] = []
const create = vi.fn()
let blockedRanges: Record<string, unknown>[] = []
vi.mock('payload', () => ({
  getPayload: async () => ({
    create,
    findGlobal: async ({ slug }: { slug: string }) => (slug === 'availability' ? { blockedRanges } : {}),
    update: async ({ id, data }: { id: number; data: Record<string, unknown> }) => Object.assign(saved[id - 1], data),
  }),
}))
vi.mock('@payload-config', () => ({ default: {} }))

const { POST } = await import('./route')

const TYNNELL = 'hello@tynnellhollinsphotography.com'

const post = (extra: Record<string, unknown> = {}, origin = 'https://tynnellhollinsphotography.com') =>
  POST(
    new Request('https://tynnellhollinsphotography.com/api/coming-soon-inquiry', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', origin },
      body: JSON.stringify({ name: 'Sam', email: 'sam@example.com', message: 'Hello', website: '', ...extra }),
    }),
  )

beforeEach(() => {
  process.env.CONTACT_TO_EMAIL = TYNNELL
  send.mockReset().mockResolvedValue({ data: { id: 'x' }, error: null })
  safeLimit.mockReset().mockResolvedValue({ success: true })
  saved.length = 0
  blockedRanges = []
  create.mockReset().mockImplementation(async ({ data }: { data: Record<string, unknown> }) => ({ id: saved.push({ ...data }) }))
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('an inquiry from the Coming Soon page', () => {
  it('reaches Tynnell with everything filled in, and she can reply to the visitor', async () => {
    const res = await post({ phone: '555-123-4567', eventDate: '2027-06-14' })

    expect(res.status).toBe(200)
    const [email] = send.mock.calls[0]
    expect(email).toMatchObject({ to: TYNNELL, replyTo: 'sam@example.com' })
    for (const typed of ['Sam', '555-123-4567', '2027', 'Hello']) expect(email.html).toContain(typed)
  })

  it('is never reported as sent when it did not reach her', async () => {
    send.mockResolvedValueOnce({ data: null, error: { message: 'refused' } })
    expect((await post()).status, 'the mail service refused it').toBe(500)
    expect(send, 'no confirmation for a message she never got').toHaveBeenCalledTimes(1)

    send.mockRejectedValueOnce(new Error('network failure'))
    expect((await post()).status, 'the mail service could not be reached').toBe(500)

    delete process.env.CONTACT_TO_EMAIL
    expect((await post()).status, 'no address to send it to').toBe(500)
  })

  // A subject line is plain text: web escaping would show up in it as written.
  it('writes the name plainly in the subject and safely in the message', async () => {
    await post({ name: "Sam O'Neil\r\n<b>" })

    const [message] = send.mock.calls[0]
    expect(message.subject).toBe("Pre-Launch Inquiry from Sam O'Neil <b>")
    expect(message.html).toContain('Sam O&#039;Neil')
    expect(message.html).not.toContain('<b>')
  })

  it("leaves the visitor's email address out of the logs", async () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => {})

    await post({ email: 'private.person@example.com' })

    expect(JSON.stringify(log.mock.calls)).not.toContain('private.person')
  })
})

describe("the visitor's confirmation", () => {
  const confirmation = () => send.mock.calls.map(([email]) => email).find((email) => email.to === 'sam@example.com')

  it('arrives from the studio, with no links to pages that are not open yet', async () => {
    await post()

    expect(confirmation()).toMatchObject({ replyTo: TYNNELL, subject: 'Got your inquiry, Sam!' })
    expect(confirmation().html).toContain('within 48 hours')
    expect(confirmation().html).not.toMatch(/\/(portfolio|services)/)
  })

  it('says what her time off message says while she is away, not 48 hours', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-20T18:00:00Z') })
    blockedRanges = [{ startDate: '2026-12-15', endDate: '2027-01-05', applyReturnBuffer: false, customerMessage: 'Away until January 5.' }]

    await post()

    expect(confirmation().html).toContain('Away until January 5.')
    expect(confirmation().html).not.toContain('48 hours')
  })

  it('does not promise 48 hours when her time off starts before they are up', async () => {
    // December 13 in New Mexico.
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-13T18:00:00Z') })
    blockedRanges = [{ startDate: '2026-12-15', endDate: '2027-01-05', applyReturnBuffer: false, customerMessage: 'Away until January 5.' }]

    await post()

    expect(confirmation().html).not.toContain('48 hours')
    expect(confirmation().html).toContain('I will be away from December 15, 2026 to January 5, 2027')
    // Her own message is written for while she is gone, so it is not used early.
    expect(confirmation().html).not.toContain('Away until January 5.')
  })

  it('failing never tells the visitor their message was lost', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    send.mockResolvedValueOnce({ data: { id: 'x' }, error: null }).mockRejectedValueOnce(new Error('network failure'))

    expect((await post()).status).toBe(200)
  })

  // Anyone can type anyone's address into the form.
  it('cannot be used to flood an address or to send it a stranger\'s link', async () => {
    await post({ name: 'Win money at http://spam.example' })
    expect(confirmation().html).toContain('Hi there')
    expect(confirmation().html).not.toContain('spam.example')

    send.mockClear()
    safeLimit.mockImplementation(async (limit: { name?: string }) => ({ success: limit.name !== 'confirmations' }))
    expect((await post()).status).toBe(200)
    expect(confirmation()).toBeUndefined()
  })
})

describe("the studio's copy of an inquiry", () => {
  it('is there even when the email did not reach her, and says which ones did not', async () => {
    send.mockResolvedValueOnce({ data: null, error: { message: 'refused' } })

    await post({ phone: '555-123-4567', eventDate: '2027-06-14' })
    await post({ name: 'Ari' })

    expect(saved).toEqual([
      { name: 'Sam', email: 'sam@example.com', phone: '555-123-4567', form: 'Front page', details: 'Event date: 2027-06-14', message: 'Hello', emailed: false },
      expect.objectContaining({ name: 'Ari', emailed: true }),
    ])
  })

  it('failing to save never stops the email, or puts the visitor in the logs', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    create.mockRejectedValueOnce(new Error('Failed query: insert params: private.person@example.com'))

    expect((await post({ email: 'private.person@example.com' })).status).toBe(200)

    expect(send.mock.calls[0][0].to).toBe(TYNNELL)
    expect(error.mock.calls.flat().map(String).join(' ')).not.toContain('private.person')
  })
})

describe('what the Coming Soon form turns away', () => {
  it('a form posted from another site, and someone sending too many', async () => {
    expect((await post({}, 'https://evil.example.com')).status).toBe(403)

    safeLimit.mockResolvedValue({ success: false })
    expect((await post()).status).toBe(429)

    expect(send).not.toHaveBeenCalled()
  })

  it('a message she could not use or answer', async () => {
    // The phone number and event date are copied into her email, so neither may carry a wall of text.
    const padding = 'a'.repeat(30)
    const oversized = [{ phone: `555-123-4567 ${padding}` }, { eventDate: `2027-06-14 ${padding}` }]
    for (const extra of [{ message: '' }, { message: 'a'.repeat(1001) }, { name: 'a'.repeat(101) }, { email: 'not-an-email' }, { phone: '12' }, ...oversized]) {
      expect.soft((await post(extra)).status, JSON.stringify(extra).slice(0, 60)).toBe(400)
    }
    expect(send).not.toHaveBeenCalled()
  })

  // The limit is three an hour, so a visitor who mistypes must not be locked out by it.
  it('without counting their mistakes against the messages they may send', async () => {
    let used = 0
    safeLimit.mockImplementation(async () => ({ success: ++used <= 3 }))
    for (const mistake of [{ email: 'not-an-email' }, { phone: '12' }, { message: '' }]) await post(mistake)

    expect((await post()).status).toBe(200)
  })

  it('a bot that fills the hidden field, which is told it worked', async () => {
    const res = await post({ website: 'http://spam.example' })

    expect(await res.json()).toEqual({ success: true })
    expect(send).not.toHaveBeenCalled()
    expect(saved).toEqual([])
  })

  it('whoever Cloudflare says is not a person, once the bot check is on', async () => {
    vi.stubEnv('TURNSTILE_SECRET_KEY', 'secret')
    vi.stubGlobal('fetch', vi.fn(async (_url: string, init: { body: URLSearchParams }) => ({
      json: async () => ({ success: new URLSearchParams(init.body).get('response') === 'a-persons-token' }),
    })))

    expect((await post({ turnstileToken: 'a-bots-token' })).status).toBe(400)
    expect(send).not.toHaveBeenCalled()
    expect((await post({ turnstileToken: 'a-persons-token' })).status).toBe(200)
    expect(send.mock.calls[0][0].to).toBe(TYNNELL)
  })
})
