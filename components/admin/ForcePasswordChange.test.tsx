// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react'

const user = { id: 7, mustChangePassword: true }
vi.mock('@payloadcms/ui', () => ({ useAuth: () => ({ user }) }))

const { ForcePasswordChange } = await import('./ForcePasswordChange')

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

function setUp(responses: Array<{ ok: boolean; json?: () => Promise<unknown> }>) {
  const fetchMock = vi.fn(async () => responses.shift() ?? { ok: true })
  vi.stubGlobal('fetch', fetchMock)
  const assign = vi.fn()
  vi.stubGlobal('location', { ...window.location, assign })
  render(<ForcePasswordChange><p>page</p></ForcePasswordChange>)
  fireEvent.change(screen.getByLabelText('New password'), { target: { value: 'a-personal-password' } })
  fireEvent.change(screen.getByLabelText('Confirm password'), { target: { value: 'a-personal-password' } })
  fireEvent.click(screen.getByRole('button', { name: 'Set password' }))
  return { fetchMock, assign }
}

describe('choosing a personal password', () => {
  it('refreshes the sign-in, so the studio stops asking, then opens the studio', async () => {
    const { fetchMock, assign } = setUp([{ ok: true }, { ok: true }])

    await waitFor(() => expect(assign).toHaveBeenCalledWith('/studio'))
    const calls = fetchMock.mock.calls as unknown as Array<[string, RequestInit]>
    expect(calls[0][0]).toBe('/api/users/7')
    expect(calls[1][0]).toBe('/api/users/refresh-token')
    expect(calls[1][1].method).toBe('POST')
  })

  it('asks for twelve characters, the same as the server, before sending anything', async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    render(<ForcePasswordChange><p>page</p></ForcePasswordChange>)
    fireEvent.change(screen.getByLabelText('New password'), { target: { value: 'elevenchars' } })
    fireEvent.change(screen.getByLabelText('Confirm password'), { target: { value: 'elevenchars' } })
    fireEvent.submit(screen.getByRole('button', { name: 'Set password' }).closest('form')!)

    expect(await screen.findByRole('alert')).toHaveTextContent('at least 12 characters')
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('does not open the studio when the new password was not saved', async () => {
    const { fetchMock, assign } = setUp([{ ok: false }])

    expect(await screen.findByRole('alert')).toHaveTextContent('Failed to update password')
    expect(assign).not.toHaveBeenCalled()
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('shows why the server refused, so they know what to change', async () => {
    const reason = 'Choose a password different from the one in your invite email.'
    setUp([{ ok: false, json: async () => ({ errors: [{ message: reason }] }) }])

    expect(await screen.findByRole('alert')).toHaveTextContent(reason)
  })

  it('says so when the sign-in could not be refreshed, instead of leaving them stuck', async () => {
    const { assign } = setUp([{ ok: true }, { ok: false }])

    expect(await screen.findByRole('alert')).toHaveTextContent('sign in again')
    expect(assign).not.toHaveBeenCalled()
  })
})
