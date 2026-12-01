import { describe, it, expect, vi } from 'vitest'

process.env.CONTACT_TO_EMAIL = 'hello@tynnellhollinsphotography.com'

const send = vi.fn().mockResolvedValue({ data: { id: 'x' }, error: null })
vi.mock('resend', () => ({ Resend: class { emails = { send } } }))
vi.mock('@/app/lib/ratelimit', () => ({
  comingSoonRatelimit: {},
  getClientIp: () => '127.0.0.1',
  safeLimit: async () => ({ success: true }),
}))

const { POST } = await import('./route')

describe('POST /api/coming-soon-inquiry', () => {
  // A subject line is plain text: web escaping would show up in it as written.
  it('writes the name plainly in the subject and safely in the message', async () => {
    const res = await POST(
      new Request('https://tynnellhollinsphotography.com/api/coming-soon-inquiry', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', origin: 'https://tynnellhollinsphotography.com' },
        body: JSON.stringify({ name: "Sam O'Neil\r\n<b>", email: 'sam@example.com', message: 'Hello' }),
      }),
    )

    expect(res.status).toBe(200)
    const [message] = send.mock.calls[0]
    expect(message.subject).toBe("Pre-Launch Inquiry from Sam O'Neil <b>")
    expect(message.html).toContain('Sam O&#039;Neil')
    expect(message.html).not.toContain('<b>')
  })
})
