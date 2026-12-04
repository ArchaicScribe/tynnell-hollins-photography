// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { InviteUserModal } from './InviteUserModal'

afterEach(() => {
  vi.unstubAllGlobals()
})

const fetchMock = vi.fn()

async function invite(answer: () => Promise<Response>) {
  fetchMock.mockReset().mockImplementation(answer)
  vi.stubGlobal('fetch', fetchMock)
  const onInvited = vi.fn()
  const user = userEvent.setup()
  render(<InviteUserModal onInvited={onInvited} />)
  await user.click(screen.getByRole('button', { name: /invite user/i }))
  await user.type(screen.getByLabelText(/full name/i), 'Jane Doe')
  await user.type(screen.getByLabelText(/^email$/i), 'jane@example.com')
  await user.click(screen.getByRole('button', { name: /send invite/i }))
  return onInvited
}

const answer = (status: number, body: object) => async () => new Response(JSON.stringify(body), { status })

describe('inviting someone to the studio', () => {
  it('invites them as an editor unless another role is chosen, and says it was sent', async () => {
    const onInvited = await invite(answer(200, { success: true }))

    expect(await screen.findByText('Invite sent')).toBeInTheDocument()
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ name: 'Jane Doe', email: 'jane@example.com', role: 'editor' })
    expect(onInvited).toHaveBeenCalled()
  })

  it('never says it was sent when it was not, and gives the reason', async () => {
    const onInvited = await invite(answer(409, { error: 'A user with that email already exists.' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('A user with that email already exists.')
    expect(screen.queryByText('Invite sent')).toBeNull()
    expect(onInvited).not.toHaveBeenCalled()
  })

  // The account exists even though the email failed, so it must show in the list.
  it('refreshes the list when the account was made but the email was not sent', async () => {
    const onInvited = await invite(answer(502, { error: 'The account was made, but the email could not be sent.' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('could not be sent')
    expect(onInvited).toHaveBeenCalled()
  })

  it('says so when the site cannot be reached', async () => {
    await invite(async () => { throw new Error('network down') })

    expect(await screen.findByRole('alert')).toHaveTextContent('Something went wrong. Please try again.')
  })
})
