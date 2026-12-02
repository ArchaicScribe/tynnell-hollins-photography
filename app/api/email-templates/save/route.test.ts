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
