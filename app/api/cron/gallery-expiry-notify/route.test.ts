import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

process.env.CRON_SECRET = 'cron-secret'

type Gallery = Record<string, unknown>
type Where = Record<string, { exists?: boolean; not_equals?: unknown }>

// A stand-in for the database: it applies the filter the job asks for to these galleries and
// remembers what the job writes back.
const galleries: Gallery[] = []
const send = vi.fn()
const findGlobal = vi.fn()
const find = async ({ where }: { where: { and: Where[] } }) => ({
  docs: galleries.filter((g) => where.and.every((rule) => Object.entries(rule).every(([field, test]) =>
    'exists' in test ? (g[field] != null) === test.exists : g[field] !== test.not_equals,
  ))),
})
const update = async ({ id, data }: { id: number; data: Gallery }) => {
  Object.assign(galleries.find((g) => g.id === id)!, data)
}
vi.mock('resend', () => ({ Resend: class { emails = { send } } }))
vi.mock('payload', () => ({ getPayload: async () => ({ find, update, findGlobal }) }))
vi.mock('@payload-config', () => ({ default: {} }))
vi.mock('@/app/lib/emailBrand', () => ({
  getEmailBrand: async () => ({ name: 'Rowan Lee Photography', location: 'Santa Fe', email: 'hi@rowanlee.test', instagramUrl: '', instagramHandle: '' }),
}))

const { GET } = await import('./route')

const run = async () => (await GET(new Request('https://example.test/api/cron/gallery-expiry-notify', { headers: { authorization: 'Bearer cron-secret' } }))).json()

const gallery = (id: number, expiresOn: string, more: Gallery = {}) => ({
  id, slug: `g${id}`, title: `Gallery ${id}`, status: 'published', clientName: 'Sam', clientEmail: `client${id}@example.com`, expiresAt: `${expiresOn}T12:00:00.000Z`, ...more,
})
const emailed = () => send.mock.calls.map((call) => call[0].to)

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-12-10T18:00:00Z'))
  galleries.length = 0
  send.mockReset().mockResolvedValue({ data: { id: 'x' }, error: null })
  findGlobal.mockReset().mockResolvedValue({ reminderDaysBefore: 3, reminderSubject: 'Expiring', reminderHeading: 'Hi {{clientName}}', reminderBody: 'Soon' })
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllEnvs()
})

describe('the "your gallery is about to expire" reminder', () => {
  it('goes to the clients whose galleries expire within the days she chose, with a link', async () => {
    galleries.push(
      gallery(1, '2026-12-12'),
      gallery(2, '2026-12-20'),
      gallery(3, '2026-12-08'),
      gallery(4, '2026-12-12', { status: 'draft' }),
      gallery(5, '2026-12-12', { expiryReminderSent: true }),
    )

    expect(await run()).toEqual({ sent: 1 })

    expect(emailed()).toEqual(['client1@example.com'])
    expect(send.mock.calls[0][0].html).toContain('/portfolio/g1')
    expect(send.mock.calls[0][0].html).toContain('Rowan Lee Photography')
  })

  it('is held back before launch for a gallery with no password, whose link would not open', async () => {
    vi.stubEnv('COMING_SOON', 'true')
    galleries.push(gallery(1, '2026-12-12'), gallery(2, '2026-12-12', { isPasswordProtected: true }))

    await run()
    expect(emailed()).toEqual(['client2@example.com'])

    // Once the site is open the first link works, so that reminder is still owed.
    vi.stubEnv('COMING_SOON', 'false')
    await run()
    expect(emailed()).toEqual(['client2@example.com', 'client1@example.com'])
  })

  it('is sent once, and tried again tomorrow when the email is refused', async () => {
    galleries.push(gallery(1, '2026-12-12'))
    send.mockResolvedValueOnce({ data: null, error: { message: 'refused' } })

    await run()
    await run()
    await run()

    expect(emailed()).toEqual(['client1@example.com', 'client1@example.com'])
  })
})
