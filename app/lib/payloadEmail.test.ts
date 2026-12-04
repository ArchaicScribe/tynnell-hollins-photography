import { describe, it, expect, vi } from 'vitest'
import { sendPayloadEmail } from './payloadEmail'
import { CONTACT_EMAIL } from './constants'

// Payload's own mail (password resets). Resend reports a refusal in its answer instead of
// throwing, so a refused send was silent.
const setup = (result: unknown = { data: { id: 'x' }, error: null }) => {
  const send = vi.fn().mockResolvedValue(result)
  const error = vi.fn()
  return { send, error, run: (message: Record<string, unknown>) => sendPayloadEmail({ emails: { send } }, message, { error }) }
}

describe('password reset mail', () => {
  it('is sent from the verified address to whoever it is for', async () => {
    const { send, run } = setup()

    await run({ to: [{ address: 'a@example.com' }, 'b@example.com'], subject: 'Reset', html: '<p>x</p>' })

    expect(send).toHaveBeenCalledWith(expect.objectContaining({
      from: `Tynnell Hollins Photography <${CONTACT_EMAIL}>`,
      to: ['a@example.com', 'b@example.com'],
      subject: 'Reset',
    }))
  })

  it('is logged when it is refused or throws, without failing the caller', async () => {
    const refused = setup({ data: null, error: { message: 'domain not verified' } })
    await refused.run({ to: 'a@example.com' })
    expect(refused.error).toHaveBeenCalledWith(expect.objectContaining({ err: { message: 'domain not verified' } }))

    const error = vi.fn()
    const send = vi.fn().mockRejectedValue(new Error('network'))
    await expect(sendPayloadEmail({ emails: { send } }, { to: 'a@example.com' }, { error })).resolves.toBeUndefined()
    expect(error).toHaveBeenCalled()
  })
})
