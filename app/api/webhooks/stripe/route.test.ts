import { describe, it, expect, vi, beforeEach } from 'vitest'

process.env.STRIPE_SECRET_KEY = 'sk_test_fake'
process.env.STRIPE_WEBHOOK_SECRET = 'whsec_fake'
process.env.CONTACT_TO_EMAIL = 'hello@tynnellhollinsphotography.com'

const constructEventMock = vi.fn()
const sendMock = vi.fn()
const findGlobalMock = vi.fn()

vi.mock('stripe', () => ({
  default: class {
    webhooks = { constructEvent: constructEventMock }
  },
}))

vi.mock('resend', () => ({
  Resend: class {
    emails = { send: sendMock }
  },
}))

vi.mock('payload', () => ({
  getPayload: vi.fn().mockResolvedValue({ findGlobal: findGlobalMock }),
}))

vi.mock('@payload-config', () => ({ default: {} }))

const { POST } = await import('./route')

function makeRequest(body: string, signature: string | null = 't=1,v1=fake'): Request {
  const headers: Record<string, string> = {}
  if (signature) headers['stripe-signature'] = signature
  return new Request('https://tynnellhollinsphotography.com/api/webhooks/stripe', {
    method: 'POST',
    headers,
    body,
  })
}

function paidSessionEvent(overrides: Record<string, unknown> = {}) {
  return {
    type: 'checkout.session.completed',
    data: {
      object: {
        payment_status: 'paid',
        amount_total: 50000,
        customer_email: 'jane@example.com',
        metadata: {
          clientName: 'Jane Doe',
          clientEmail: 'jane@example.com',
          packageName: 'Wedding Package',
          sessionDate: '2026-08-15',
        },
        ...overrides,
      },
    },
  }
}

beforeEach(() => {
  vi.clearAllMocks()
  findGlobalMock.mockResolvedValue({ blockedRanges: [] })
  sendMock.mockResolvedValue({ data: { id: 'email_123' }, error: null })
})

describe('POST /api/webhooks/stripe - happy path', () => {
  it('notifies Tynnell and sends the receipt to the address the client typed at checkout', async () => {
    // The booking form's email (metadata) wins over whatever address the
    // client used inside Stripe's hosted page (customer_email).
    constructEventMock.mockReturnValue(paidSessionEvent({
      customer_email: 'typed-into-stripe@example.com',
      metadata: {
        clientName: 'Jane Doe',
        clientEmail: 'from-booking-form@example.com',
        packageName: 'Wedding Package',
        sessionDate: '2026-08-15',
      },
    }))

    const res = await POST(makeRequest('{}'))

    expect(res.status).toBe(200)
    const sent = sendMock.mock.calls.map(call => ({ to: call[0].to, subject: call[0].subject as string, replyTo: call[0].replyTo }))
    expect(sent).toHaveLength(2)
    expect(sent).toEqual(expect.arrayContaining([
      { to: 'hello@tynnellhollinsphotography.com', subject: expect.stringMatching(/^New Booking Deposit/), replyTo: undefined },
      // A client who answers their receipt reaches her.
      { to: 'from-booking-form@example.com', subject: expect.stringMatching(/^Your deposit is confirmed/), replyTo: 'hello@tynnellhollinsphotography.com' },
    ]))
  })

  it('verifies the signature against the raw request body, not a re-serialized one', async () => {
    // Stripe signs the exact bytes it sent. Parsing and re-stringifying
    // changes whitespace and key order, which fails every real webhook.
    const rawBody = '{"id":"evt_1",  "type":"checkout.session.completed"}'
    constructEventMock.mockReturnValue(paidSessionEvent())

    await POST(makeRequest(rawBody, 't=1,v1=abc'))

    expect(constructEventMock).toHaveBeenCalledWith(rawBody, 't=1,v1=abc', 'whsec_fake')
  })
})

describe('POST /api/webhooks/stripe - sad paths', () => {
  it('rejects a request with an invalid signature', async () => {
    constructEventMock.mockImplementation(() => { throw new Error('invalid signature') })
    const res = await POST(makeRequest('{}'))
    expect(res.status).toBe(400)
    expect(sendMock).not.toHaveBeenCalled()
  })

  it('does not confirm a booking that has not been paid', async () => {
    constructEventMock.mockReturnValue(paidSessionEvent({ payment_status: 'unpaid' }))
    const res = await POST(makeRequest('{}'))
    const json = await res.json()

    expect(res.status).toBe(200)
    expect(json).toEqual({ received: true })
    expect(sendMock).not.toHaveBeenCalled()
  })

  it('sends nothing for other kinds of Stripe event, even about a paid session', async () => {
    constructEventMock.mockReturnValue({ ...paidSessionEvent(), type: 'checkout.session.expired' })
    const res = await POST(makeRequest('{}'))
    expect(res.status).toBe(200)
    expect(sendMock).not.toHaveBeenCalled()
  })

  // A booking is stored nowhere else, so an unsent notification asks Stripe to send the
  // event again. The client still gets the receipt now.
  it('asks Stripe to try again when the notification to Tynnell fails', async () => {
    constructEventMock.mockReturnValue(paidSessionEvent())
    sendMock
      .mockResolvedValueOnce({ data: null, error: { message: 'Resend API error' } })
      .mockResolvedValueOnce({ data: { id: 'email_456' }, error: null })
    const res = await POST(makeRequest('{}'))
    expect(res.status).toBe(500)
    expect(sendMock).toHaveBeenCalledTimes(2)
  })

  it('does not ask Stripe to try again when only the client receipt fails', async () => {
    constructEventMock.mockReturnValue(paidSessionEvent())
    sendMock
      .mockResolvedValueOnce({ data: { id: 'email_123' }, error: null })
      .mockResolvedValueOnce({ data: null, error: { message: 'bad address' } })
    const res = await POST(makeRequest('{}'))
    expect(res.status).toBe(200)
  })

  it('skips the client receipt email when no valid client email is available', async () => {
    constructEventMock.mockReturnValue(
      paidSessionEvent({ customer_email: null, metadata: { clientName: 'Jane Doe', packageName: 'Wedding Package' } }),
    )
    const res = await POST(makeRequest('{}'))
    expect(res.status).toBe(200)
    // Only the internal notification email should have been attempted.
    expect(sendMock).toHaveBeenCalledTimes(1)
  })

  it('still returns 200 even if the availability lookup throws (non-fatal)', async () => {
    constructEventMock.mockReturnValue(paidSessionEvent())
    findGlobalMock.mockRejectedValue(new Error('DB unreachable'))
    const res = await POST(makeRequest('{}'))
    expect(res.status).toBe(200)
    expect(sendMock).toHaveBeenCalledTimes(2)
  })
})

describe('POST /api/webhooks/stripe - what the emails say', () => {
  const sent = () => sendMock.mock.calls.map((call) => ({ ...call[0], options: call[1] }))

  // Without this a retried event would email the same people again.
  it('labels each email so a repeat of the same booking is not sent twice', async () => {
    constructEventMock.mockReturnValue(paidSessionEvent({ id: 'cs_test_1' }))
    await POST(makeRequest('{}'))

    expect(sent().map((m) => m.options)).toEqual([
      { idempotencyKey: 'booking-notify/cs_test_1' },
      { idempotencyKey: 'booking-receipt/cs_test_1' },
    ])
  })

  // Bank payments and the like are confirmed later, in a second event.
  it('sends both emails when a delayed payment succeeds', async () => {
    constructEventMock.mockReturnValue({ ...paidSessionEvent(), type: 'checkout.session.async_payment_succeeded' })
    const res = await POST(makeRequest('{}'))

    expect(res.status).toBe(200)
    expect(sendMock).toHaveBeenCalledTimes(2)
  })

  // A line break in a subject can get the whole email refused.
  it('writes names plainly on one line in subjects and safely in the message', async () => {
    const metadata = { clientName: "Sam\r\nO'Neil <b>", clientEmail: 'sam@example.com', packageName: 'Mini & Me', sessionDate: '2026-08-15' }
    constructEventMock.mockReturnValue(paidSessionEvent({ metadata }))
    await POST(makeRequest('{}'))

    const [notify, receipt] = sent()
    expect(notify.subject).toBe("New Booking Deposit: Mini & Me - Sam O'Neil <b>")
    expect(receipt.subject).toBe('Your deposit is confirmed - Mini & Me')
    expect(notify.html).toContain('Sam O&#039;Neil &lt;b&gt;')
    expect(notify.html).not.toContain('<b>')
  })

  it.each([
    [50000, '$500'],
    [12550, '$125.50'],
  ])('states the amount paid exactly: %i cents', async (cents, shown) => {
    constructEventMock.mockReturnValue(paidSessionEvent({ amount_total: cents }))
    await POST(makeRequest('{}'))

    for (const message of sent()) expect(message.html).toContain(shown)
  })

  it('shows the requested day as chosen, whatever the server time zone', async () => {
    const zone = process.env.TZ
    process.env.TZ = 'America/Los_Angeles'
    try {
      constructEventMock.mockReturnValue(paidSessionEvent())
      await POST(makeRequest('{}'))
      expect(sent()[0].html).toContain('August 15, 2026')
    } finally {
      process.env.TZ = zone
    }
  })
})

describe('POST /api/webhooks/stripe - what else the client receipt says', () => {
  const receipt = () => sendMock.mock.calls.map((call) => call[0]).find((message) => message.to === 'jane@example.com')

  it('tells a client who pays during her time off, using her own words safely', async () => {
    const day = (offset: number) => new Date(Date.now() + offset * 24 * 60 * 60 * 1000).toISOString()
    findGlobalMock.mockResolvedValue({
      blockedRanges: [{ startDate: day(-3), endDate: day(10), customerMessage: 'Out with the new baby <3' }],
    })
    constructEventMock.mockReturnValue(paidSessionEvent())

    await POST(makeRequest('{}'))

    expect(receipt().html).toContain('Out with the new baby &lt;3')
  })

  it('uses the name and contact email saved in Site Settings', async () => {
    findGlobalMock.mockImplementation(({ slug }: { slug: string }) =>
      Promise.resolve(slug === 'site-config' ? { title: 'Rowan Lee Photography', email: 'hi@rowanlee.test' } : { blockedRanges: [] }),
    )
    constructEventMock.mockReturnValue(paidSessionEvent())

    await POST(makeRequest('{}'))

    expect(receipt().html).toContain('Rowan Lee Photography')
    expect(receipt().html).toContain('mailto:hi@rowanlee.test')
  })
})
