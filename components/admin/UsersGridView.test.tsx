// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import { UsersGridView } from './UsersGridView'

function mockFetchOnce(response: unknown, ok = true) {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
    ok,
    json: () => Promise.resolve(response),
  }))
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('the list of studio accounts', () => {
  it('marks who has not yet replaced their emailed password', async () => {
    mockFetchOnce({
      docs: [
        { id: 1, email: 'new@example.com', name: 'New User', mustChangePassword: true },
        { id: 2, email: 'old@example.com', name: 'Old User', mustChangePassword: false },
      ],
    })

    render(<UsersGridView />)

    expect(await screen.findAllByText('Password reset pending')).toHaveLength(1)
    expect(screen.getByTitle('New User')).toHaveTextContent('Password reset pending')
  })

  // An ended sign-in still answers with readable data, which used to show as "no users".
  it('says the list could not be loaded instead of showing it as empty', async () => {
    mockFetchOnce({ error: 'Unauthorized' }, false)

    render(<UsersGridView />)

    expect(await screen.findByRole('alert')).toHaveTextContent(/couldn't load users/i)
    expect(screen.queryByText('No users yet.')).not.toBeInTheDocument()
  })
})
