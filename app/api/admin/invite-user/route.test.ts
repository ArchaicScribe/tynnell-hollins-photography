import { describe, it, expect, vi, beforeEach } from 'vitest'

const send = vi.fn()
const create = vi.fn()
vi.mock('resend', () => ({ Resend: class { emails = { send } } }))
vi.mock('@payload-config', () => ({ default: {} }))
vi.mock('next/headers', () => ({ headers: async () => new Headers() }))
vi.mock('payload', () => ({
  getPayload: async () => ({
    auth: async () => ({ user: { id: 1, role: 'admin' } }),
    find: async () => ({ docs: [] }),
    create,
    logger: { error: vi.fn() },
  }),
  ValidationError: class extends Error {},
}))

const { POST } = await import('./route')
const invite = () => POST(new Request('https://example.test/api/admin/invite-user', { method: 'POST', body: JSON.stringify({ name: 'Sam', email: 'sam@example.com' }) }))

beforeEach(() => {
  send.mockReset()
  create.mockReset().mockResolvedValue({ id: 2 })
})

describe('POST /api/admin/invite-user', () => {
  it('creates an editor, not an admin, who must choose a new password', async () => {
    send.mockResolvedValue({ data: { id: 'x' }, error: null })

    expect((await invite()).status).toBe(200)
    const { data } = create.mock.calls[0][0]
    expect(data).toMatchObject({ email: 'sam@example.com', role: 'editor', mustChangePassword: true })
    // A week, so a password left in an inbox does not stay good for ever.
    const daysLeft = (Date.parse(data.tempPasswordExpiresAt) - Date.now()) / 86_400_000
    expect(Math.round(daysLeft)).toBe(7)
  })

  // The mail service answers a refusal with an error value, not an exception.
  it('does not report success when the mail service refused the invite email', async () => {
    send.mockResolvedValue({ data: null, error: { message: 'domain not verified' } })

    const res = await invite()

    expect(res.status).toBe(502)
    const { error } = await res.json()
    expect(error).toMatch(/invite email failed/i)
    // Nobody is shown the temporary password, so the advice must not depend on knowing it.
    expect(error).toMatch(/Forgot password/)
    expect(error).not.toMatch(/share the login/i)
  })
})
