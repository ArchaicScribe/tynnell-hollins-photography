import { describe, it, expect, vi, beforeEach } from 'vitest'

const updateGlobal = vi.fn()
vi.mock('@/app/lib/builderAuth', () => ({ requireAdminUser: async () => ({ payload: { updateGlobal } }) }))

const { POST } = await import('./route')

const post = (body: unknown) =>
  POST(new Request('https://example.com/api/email-templates/save', { method: 'POST', body: JSON.stringify(body) }))

beforeEach(() => {
  updateGlobal.mockReset()
  updateGlobal.mockResolvedValue({})
})

describe('POST /api/email-templates/save', () => {
  it('saves any whole number of days from none to a year', async () => {
    for (const days of [0, 365]) {
      expect.soft((await post({ reminderDaysBefore: days })).status).toBe(200)
    }
    expect(updateGlobal).toHaveBeenLastCalledWith({ slug: 'email-templates', data: { reminderDaysBefore: 365 } })
  })

  it('refuses anything else as the reminder days, saving nothing', async () => {
    for (const days of [-1, 366, 2.5, '3']) {
      const res = await post({ shareSubject: 'Hello', reminderDaysBefore: days })
      expect.soft(res.status, String(days)).toBe(400)
      expect.soft((await res.json()).error, String(days)).toMatch(/0 and 365/)
    }
    expect(updateGlobal).not.toHaveBeenCalled()
  })

  it('saves the wording without the days when the days are not sent', async () => {
    expect((await post({ shareSubject: 'Hello' })).status).toBe(200)
    expect(updateGlobal).toHaveBeenCalledWith({ slug: 'email-templates', data: { shareSubject: 'Hello' } })
  })
})

describe('POST /api/email-templates/save, wording a client would receive', () => {
  const refused = async (body: Record<string, unknown>) => {
    const res = await post(body)
    expect(res.status).toBe(400)
    expect(updateGlobal).not.toHaveBeenCalled()
    return (await res.json()).error as string
  }

  // Resend refuses an email with no subject, so the share button would only ever fail.
  it('refuses a blank subject, heading or message', async () => {
    expect(await refused({ shareSubject: '  ' })).toBe('Gallery sharing subject cannot be blank.')
  })

  // A mistyped word in braces reaches the client exactly as written.
  it('refuses a word in braces that nothing fills in, and says which are allowed', async () => {
    expect(await refused({ shareBody: 'Hi {{client_name}}' })).toBe(
      'Gallery sharing message: {{client_name}} is not filled in. You can use {{clientName}}, {{galleryTitle}}, {{passwordNote}}.',
    )
  })

  it('knows each email has its own words', async () => {
    expect(await refused({ shareSubject: 'Ends {{expiresAt}}' })).toContain('{{expiresAt}} is not filled in')
    expect(await refused({ reminderButtonLabel: 'See {{galleryTitle}}' })).toContain('Button text is used as typed')
  })

  it('catches braces with spaces inside', async () => {
    expect(await refused({ reminderSubject: '{{ galleryTitle }} ends soon' })).toContain('{{ galleryTitle }} is not filled in')
  })

  it('saves good wording, and a blank button label', async () => {
    const data = { reminderBody: 'Hi {{clientName}}, ends {{expiresAt}}', shareButtonLabel: '' }

    expect((await post(data)).status).toBe(200)
    expect(updateGlobal).toHaveBeenCalledWith({ slug: 'email-templates', data })
  })
})
