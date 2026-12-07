import { describe, it, expect, vi, beforeEach } from 'vitest'

const send = vi.fn()
const findByID = vi.fn()
const update = vi.fn()
vi.mock('resend', () => ({ Resend: class { emails = { send } } }))
vi.mock('@/app/lib/builderAuth', () => ({
  requireBuilderUser: async () => ({
    payload: { findByID, update, findGlobal: async () => ({ shareSubject: 'Your gallery', shareBody: '{{passwordNote}}' }) },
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
  vi.unstubAllEnvs()
  send.mockReset().mockResolvedValue({ data: { id: 'x' }, error: null })
  update.mockReset()
})

describe('POST /api/galleries/[id]/share', () => {
  it('emails the client the link, under the name and contact email in Site Settings', async () => {
    findByID.mockResolvedValue({ id: 3, slug: 'smith', title: 'Smith', status: 'published' })

    expect((await share()).status).toBe(200)
    const email = send.mock.calls[0][0]
    expect(email.to).toEqual('client@example.com')
    expect(email.html).toContain('/portfolio/smith')
    expect(email.html).toContain('Rowan Lee Photography')
    expect(email.html).toContain('mailto:hi@rowanlee.test')
  })

  it('tells the client of a locked gallery the password comes separately, and records who it went to', async () => {
    findByID.mockResolvedValue({ id: 3, slug: 'smith', title: 'Smith', status: 'published', isPasswordProtected: true })

    await share()

    expect(send.mock.calls[0][0].html).toContain('share the password with you separately')
    expect(update.mock.calls[0][0].data).toMatchObject({ clientEmail: 'client@example.com' })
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

  // Before launch only password protected galleries open. Any other link shows the coming soon page.
  it('before launch, refuses to email a link to a gallery with no password, and says why', async () => {
    vi.stubEnv('COMING_SOON', 'true')
    findByID.mockResolvedValue({ id: 3, slug: 'smith', title: 'Smith', status: 'published' })

    const res = await share()

    expect(res.status).toBe(409)
    expect((await res.json()).error).toBe('Until the website launches, only password protected galleries open. Turn on a password and save, then send the email.')
    expect(send).not.toHaveBeenCalled()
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
