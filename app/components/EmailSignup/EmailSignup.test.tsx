// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react'
import EmailSignupForm from './EmailSignupForm'

const fetchMock = vi.fn()

function reply(status: number, body: unknown) {
  fetchMock.mockResolvedValue({ ok: status < 400, status, json: async () => body })
}

const signUp = (kind: 'freebie' | 'newsletter' = 'freebie') => {
  render(<EmailSignupForm kind={kind} buttonText="Send me the guide" successMessage="Check your inbox." />)
  fireEvent.change(screen.getByLabelText(/first name/i), { target: { value: 'Jane' } })
  fireEvent.change(screen.getByLabelText(/^email/i), { target: { value: 'jane@example.com' } })
  fireEvent.click(screen.getByRole('button', { name: 'Send me the guide' }))
}

beforeEach(() => vi.stubGlobal('fetch', fetchMock))
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  fetchMock.mockReset()
})

describe('signing up by email', () => {
  it('sends the name, email and kind of signup, and replaces the form with the thank-you', async () => {
    reply(200, { success: true, freebieSent: true })
    signUp()

    expect(await screen.findByText('Check your inbox.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Send me the guide' })).not.toBeInTheDocument()
    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe('/api/subscribe')
    expect(JSON.parse(init.body)).toMatchObject({ email: 'jane@example.com', firstName: 'Jane', kind: 'freebie', website: '' })
  })

  // Before the guide exists, the signup still counts but no email goes out.
  it('does not promise a guide in the inbox when none was sent', async () => {
    reply(200, { success: true, freebieSent: false })
    signUp()

    expect(await screen.findByText(/you're on the list/i)).toBeInTheDocument()
    expect(screen.queryByText('Check your inbox.')).not.toBeInTheDocument()
  })

  it('says why it did not go through and keeps what was typed', async () => {
    reply(429, { error: 'Too many requests. Please try again later.' })
    signUp('newsletter')
    expect(await screen.findByRole('alert')).toHaveTextContent('Too many requests')
    expect(screen.getByLabelText(/^email/i)).toHaveValue('jane@example.com')
    cleanup()

    fetchMock.mockRejectedValue(new Error('offline'))
    signUp('newsletter')
    expect(await screen.findByRole('alert')).toHaveTextContent(/something went wrong/i)
  })

  it('cannot be sent twice while the first request is still going', async () => {
    fetchMock.mockReturnValue(new Promise(() => {}))
    signUp('newsletter')

    await waitFor(() => expect(screen.getByRole('button', { name: /sending/i })).toBeDisabled())
  })

  // A person who could see or tab to the trap field would fill it and be silently ignored.
  it('keeps the honeypot field away from people and screen readers', () => {
    render(<EmailSignupForm kind="newsletter" buttonText="Send me the guide" successMessage="Thanks!" />)

    const honeypot = document.querySelector('input[name="website"]') as HTMLInputElement
    expect(honeypot).toHaveAttribute('tabindex', '-1')
    expect(honeypot.closest('[aria-hidden="true"]')).not.toBeNull()
  })
})
