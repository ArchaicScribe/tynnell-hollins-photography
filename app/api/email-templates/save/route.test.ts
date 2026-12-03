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
  it.each([3, 0, 365])('saves %s days', async (days) => {
    const res = await post({ reminderDaysBefore: days })

    expect(res.status).toBe(200)
    expect(updateGlobal).toHaveBeenCalledWith({ slug: 'email-templates', data: { reminderDaysBefore: days } })
  })

  it.each([[-1], [2.5], [366], ['3'], [null], [Number.NaN]])('refuses %s as the reminder days, saving nothing', async (days) => {
    const res = await post({ shareSubject: 'Hello', reminderDaysBefore: days })

    expect(res.status).toBe(400)
    expect((await res.json()).error).toMatch(/0 and 365/)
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
  it.each([
    ['shareSubject', 'Gallery sharing subject'],
    ['shareHeading', 'Gallery sharing heading'],
    ['reminderBody', 'Expiry reminder message'],
  ])('refuses a blank %s', async (key, name) => {
    expect(await refused({ [key]: '  ' })).toBe(`${name} cannot be blank.`)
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
