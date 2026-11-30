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

describe('sendPayloadEmail', () => {
  it('sends from the site address on the verified domain', async () => {
    const { send, run } = setup()

    await run({ to: 'a@example.com', subject: 'Reset', html: '<p>x</p>' })

    expect(send).toHaveBeenCalledWith(expect.objectContaining({ from: `Tynnell Hollins Photography <${CONTACT_EMAIL}>`, to: 'a@example.com', subject: 'Reset' }))
  })

  it('logs a send the mail service refused', async () => {
    const { error, run } = setup({ data: null, error: { message: 'domain not verified' } })

    await run({ to: 'a@example.com', subject: 'Reset' })

    expect(error).toHaveBeenCalledWith(expect.objectContaining({ err: { message: 'domain not verified' } }))
  })

  it('logs a send that threw, without failing the caller', async () => {
    const error = vi.fn()
    const send = vi.fn().mockRejectedValue(new Error('network'))

    await expect(sendPayloadEmail({ emails: { send } }, { to: 'a@example.com' }, { error })).resolves.toBeUndefined()
    expect(error).toHaveBeenCalled()
  })

  it('accepts address objects', async () => {
    const { send, run } = setup()

    await run({ to: [{ address: 'a@example.com' }, 'b@example.com'], from: { name: 'Studio', address: 'x@example.com' } })

    expect(send).toHaveBeenCalledWith(expect.objectContaining({ to: ['a@example.com', 'b@example.com'], from: 'Studio <x@example.com>' }))
  })
})
