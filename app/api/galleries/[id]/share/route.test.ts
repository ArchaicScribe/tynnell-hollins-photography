import { describe, it, expect, vi, beforeEach } from 'vitest'

const send = vi.fn()
const findByID = vi.fn()
const update = vi.fn()
vi.mock('resend', () => ({ Resend: class { emails = { send } } }))
vi.mock('@/app/lib/builderAuth', () => ({
  requireBuilderUser: async () => ({
    payload: { findByID, update, findGlobal: async () => ({ shareSubject: 'Your gallery' }) },
  }),
}))

vi.mock('@/app/lib/emailBrand', () => ({
  getEmailBrand: async () => ({ name: 'Rowan Lee Photography', location: 'Santa Fe', email: 'hi@rowanlee.test', instagramUrl: '', instagramHandle: '' }),
}))

const { POST } = await import('./route')

const share = () =>
  POST(
    new Request('https://example.test/api/galleries/3/share', { method: 'POST', body: JSON.stringify({ clientEmail: 'client@example.com' }) }),
    { params: Promise.resolve({ id: '3' }) },
  )

beforeEach(() => {
  send.mockReset().mockResolvedValue({ data: { id: 'x' }, error: null })
  update.mockReset()
})

describe('POST /api/galleries/[id]/share', () => {
  it('emails the link to a published gallery', async () => {
    findByID.mockResolvedValue({ id: 3, slug: 'smith', title: 'Smith', status: 'published' })

    expect((await share()).status).toBe(200)
    expect(send).toHaveBeenCalledTimes(1)
  })

  // Galleries made before the status existed have none, and are public.
  it('emails the link to an older gallery with no status', async () => {
    findByID.mockResolvedValue({ id: 3, slug: 'smith', title: 'Smith' })

    expect((await share()).status).toBe(200)
  })

  // Otherwise the studio shows the client as sent their gallery when nothing reached them.
  it('records nothing as shared when the email could not be sent', async () => {
    findByID.mockResolvedValue({ id: 3, slug: 'smith', title: 'Smith', status: 'published' })
    send.mockResolvedValue({ data: null, error: { message: 'bad address' } })

    expect((await share()).status).toBe(502)
    expect(update).not.toHaveBeenCalled()
  })

  // The public page of a draft does not exist, so the client would get a dead link.
  it('refuses to email a link to a draft gallery, and says why', async () => {
    findByID.mockResolvedValue({ id: 3, slug: 'smith', title: 'Smith', status: 'draft' })

    const res = await share()

    expect(res.status).toBe(409)
    expect((await res.json()).error).toBe('This gallery is still a draft, so the link would not open. Publish and save it, then send the email.')
    expect(send).not.toHaveBeenCalled()
    expect(update).not.toHaveBeenCalled()
  })
})

describe('POST /api/galleries/[id]/share, business details', () => {
  it('puts the name and contact email from Site Settings in the email', async () => {
    findByID.mockResolvedValue({ id: 3, slug: 'smith', title: 'Smith', status: 'published' })

    await share()

    const html = send.mock.calls[0][0].html
    expect(html).toContain('Rowan Lee Photography')
    expect(html).toContain('mailto:hi@rowanlee.test')
  })
})
