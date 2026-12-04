import { describe, it, expect, vi, beforeEach } from 'vitest'

process.env.STRIPE_SECRET_KEY = 'sk_test_fake'

const createSessionMock = vi.fn()
const findGlobalMock = vi.fn()
const findMock = vi.fn()
const safeLimitMock = vi.fn()

vi.mock('stripe', () => ({
  default: class {
    checkout = { sessions: { create: createSessionMock } }
  },
}))

vi.mock('payload', () => ({
  getPayload: vi.fn().mockResolvedValue({ findGlobal: findGlobalMock, find: findMock }),
}))

vi.mock('@payload-config', () => ({ default: {} }))

vi.mock('@/app/lib/ratelimit', () => ({
  checkoutRatelimit: {},
  getClientIp: vi.fn().mockReturnValue('127.0.0.1'),
  safeLimit: (...args: unknown[]) => safeLimitMock(...args),
}))

const { POST } = await import('./route')

const ALLOWED_ORIGIN = 'https://tynnellhollinsphotography.com'

function futureDate(daysFromNow: number): string {
  const d = new Date()
  d.setHours(0, 0, 0, 0)
  d.setDate(d.getDate() + daysFromNow)
  return d.toISOString().split('T')[0]
}

/** A day as Payload returns a date field: a full ISO timestamp at UTC midnight. */
function payloadDate(daysFromNow: number): string {
  return `${futureDate(daysFromNow)}T00:00:00.000Z`
}

function validBody(overrides: Record<string, unknown> = {}) {
  return {
    packageName: 'Wedding Package',
    depositAmount: 500,
    clientName: 'Jane Doe',
    clientEmail: 'jane@example.com',
    sessionDate: futureDate(10),
    ...overrides,
  }
}

function makeRequest(body: Record<string, unknown>, origin: string | null = ALLOWED_ORIGIN): Request {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' }
  if (origin) headers.origin = origin
  return new Request('https://tynnellhollinsphotography.com/api/checkout', {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
  })
}

// What Tynnell has saved under Booking Settings and Availability.
function herSettings({ booking = {}, blockedRanges = [] as unknown[] } = {}) {
  findGlobalMock.mockImplementation(({ slug }: { slug: string }) => {
    if (slug === 'booking-settings') return Promise.resolve({ minLeadTimeHours: 48, maxBookingMonths: 24, ...booking })
    if (slug === 'availability') return Promise.resolve({ blockedRanges })
    return Promise.resolve(null)
  })
}

beforeEach(() => {
  vi.clearAllMocks()
  safeLimitMock.mockResolvedValue({ success: true })
  herSettings()
  findMock.mockResolvedValue({ docs: [{ id: 1, title: 'Wedding Package', depositAmount: 500 }] })
  createSessionMock.mockResolvedValue({ url: 'https://checkout.stripe.com/pay/cs_test_123' })
})

describe('POST /api/checkout - happy path', () => {
  it('charges the deposit in cents and records the booking details for the webhook', async () => {
    findMock.mockResolvedValue({ docs: [{ id: 1, title: 'Wedding Package', depositAmount: 19.99 }] })
    const sessionDate = futureDate(10)

    const res = await POST(makeRequest(validBody({ depositAmount: 19.99, sessionDate })))

    expect(await res.json()).toEqual({ url: 'https://checkout.stripe.com/pay/cs_test_123' })
    const session = createSessionMock.mock.calls[0][0]
    expect(session.line_items).toHaveLength(1)
    expect(session.line_items[0].price_data.unit_amount).toBe(1999)
    expect(session.line_items[0].price_data.currency).toBe('usd')
    expect(session.customer_email).toBe('jane@example.com')
    // The Stripe webhook reads these to send the confirmation emails.
    expect(session.metadata).toEqual({
      clientName: 'Jane Doe',
      clientEmail: 'jane@example.com',
      packageName: 'Wedding Package',
      sessionDate,
    })
  })

  it('brings the client back to the thank-you page after paying, or the cancelled page if they back out', async () => {
    await POST(makeRequest(validBody()))

    const session = createSessionMock.mock.calls[0][0]
    expect(session.success_url).toContain('/book/success')
    expect(session.cancel_url).toContain('/book/cancel')
  })

  // Reading her settings is not allowed to stand between a client and paying.
  it('still takes the deposit when her booking settings cannot be read', async () => {
    findGlobalMock.mockRejectedValue(new Error('DB unreachable'))

    const res = await POST(makeRequest(validBody()))

    expect(res.status).toBe(200)
    expect(createSessionMock).toHaveBeenCalledTimes(1)
  })
})

describe('POST /api/checkout - two packages with the same name', () => {
  it('takes the deposit of either one', async () => {
    const same = [{ id: 1, title: 'Wedding Package', depositAmount: 750 }, { id: 2, title: 'Wedding Package', depositAmount: 500 }]
    findMock.mockImplementation(async ({ limit }: { limit?: number }) => ({ docs: same.slice(0, limit) }))

    const res = await POST(makeRequest(validBody({ depositAmount: 500 })))

    expect(res.status).toBe(200)
  })
})

describe('POST /api/checkout - sad paths', () => {
  it('rejects a disallowed origin', async () => {
    const res = await POST(makeRequest(validBody(), 'https://evil.example.com'))
    expect(res.status).toBe(403)
    expect(createSessionMock).not.toHaveBeenCalled()
  })

  it('stops opening payment pages for someone making too many attempts', async () => {
    safeLimitMock.mockResolvedValue({ success: false })
    const res = await POST(makeRequest(validBody()))
    expect(res.status).toBe(429)
    expect(createSessionMock).not.toHaveBeenCalled()
  })

  it('rejects a request missing required fields', async () => {
    const res = await POST(makeRequest(validBody({ packageName: '' })))
    expect(res.status).toBe(400)
  })

  it('rejects non-string field types', async () => {
    const res = await POST(makeRequest(validBody({ clientName: 12345 })))
    expect(res.status).toBe(400)
  })

  it('rejects a field exceeding the maximum length', async () => {
    const res = await POST(makeRequest(validBody({ packageName: 'a'.repeat(300) })))
    expect(res.status).toBe(400)
  })

  it('rejects an invalid client email', async () => {
    const res = await POST(makeRequest(validBody({ clientEmail: 'not-an-email' })))
    expect(res.status).toBe(400)
  })

  it('refuses a date sooner than the notice she asks for', async () => {
    herSettings({ booking: { minLeadTimeHours: 14 * 24 } })
    const res = await POST(makeRequest(validBody({ sessionDate: futureDate(10) })))
    expect(res.status).toBe(400)
    expect(createSessionMock).not.toHaveBeenCalled()
  })

  it('refuses a date further out than the booking window she set', async () => {
    herSettings({ booking: { maxBookingMonths: 2 } })
    const res = await POST(makeRequest(validBody({ sessionDate: futureDate(100) })))
    expect(res.status).toBe(400)
    expect(createSessionMock).not.toHaveBeenCalled()
  })

  it('refuses a date inside her time off', async () => {
    herSettings({ blockedRanges: [{ startDate: payloadDate(5), endDate: payloadDate(15), applyReturnBuffer: false }] })
    const res = await POST(makeRequest(validBody({ sessionDate: futureDate(10) })))
    expect(res.status).toBe(400)
    expect(createSessionMock).not.toHaveBeenCalled()
  })

  it('rejects an unrecognized package name (not in Payload)', async () => {
    findMock.mockResolvedValue({ docs: [] })
    const res = await POST(makeRequest(validBody()))
    expect(res.status).toBe(400)
  })

  it('rejects a deposit amount that does not match the canonical Payload price', async () => {
    findMock.mockResolvedValue({ docs: [{ id: 1, title: 'Wedding Package', depositAmount: 750 }] })
    const res = await POST(makeRequest(validBody({ depositAmount: 1 })))
    expect(res.status).toBe(400)
    expect(createSessionMock).not.toHaveBeenCalled()
  })

  it('returns 500 when Stripe session creation throws', async () => {
    createSessionMock.mockRejectedValue(new Error('Stripe API down'))
    const res = await POST(makeRequest(validBody()))
    expect(res.status).toBe(500)
  })
})
