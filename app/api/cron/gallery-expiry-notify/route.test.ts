import { describe, it, expect, vi, beforeEach } from 'vitest'

process.env.CRON_SECRET = 'cron-secret'

const send = vi.fn()
const find = vi.fn()
const update = vi.fn()
const findGlobal = vi.fn()
vi.mock('resend', () => ({ Resend: class { emails = { send } } }))
vi.mock('payload', () => ({ getPayload: async () => ({ find, update, findGlobal }) }))
vi.mock('@payload-config', () => ({ default: {} }))
vi.mock('@/app/lib/emailBrand', () => ({
  getEmailBrand: async () => ({ name: 'Rowan Lee Photography', location: 'Santa Fe', email: 'hi@rowanlee.test', instagramUrl: '', instagramHandle: '' }),
}))

const { GET } = await import('./route')

const run = () => GET(new Request('https://example.test/api/cron/gallery-expiry-notify', { headers: { authorization: 'Bearer cron-secret' } }))

beforeEach(() => {
  send.mockReset().mockResolvedValue({ data: { id: 'x' }, error: null })
  find.mockReset()
  update.mockReset()
  findGlobal.mockReset().mockResolvedValue({ reminderDaysBefore: 3, reminderSubject: 'Expiring', reminderHeading: 'Hi', reminderBody: 'Soon' })
})

describe('GET /api/cron/gallery-expiry-notify', () => {
  it('sends the reminder with the name and contact email from Site Settings', async () => {
    const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString()
    find.mockResolvedValue({ docs: [{ id: 1, slug: 'smith', title: 'Smith', clientEmail: 'c@example.com', clientName: 'Sam', expiresAt: tomorrow }] })

    const res = await run()

    expect((await res.json()).sent).toBe(1)
    const html = send.mock.calls[0][0].html
    expect(html).toContain('Rowan Lee Photography')
    expect(html).toContain('mailto:hi@rowanlee.test')
  })

  it('refuses a request without the secret', async () => {
    const res = await GET(new Request('https://example.test/api/cron/gallery-expiry-notify'))

    expect(res.status).toBe(401)
    expect(send).not.toHaveBeenCalled()
  })
})
