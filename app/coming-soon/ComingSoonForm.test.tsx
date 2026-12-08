// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react'

// The Coming Soon inquiry form carries the same bot checks as the contact form: a hidden field
// only a bot fills in, and Cloudflare Turnstile once a site key is set.

const fetchMock = vi.fn()

afterEach(() => {
  cleanup()
  fetchMock.mockReset()
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  vi.doUnmock('@/app/components/Turnstile/Turnstile')
  vi.resetModules()
})

async function open(options: { siteKey?: string; repliesAfter?: string } = {}) {
  vi.resetModules()
  if (options.siteKey) vi.stubEnv('NEXT_PUBLIC_TURNSTILE_SITE_KEY', options.siteKey)
  let mounts = 0
  vi.doMock('@/app/components/Turnstile/Turnstile', async () => {
    const React = await import('react')
    return {
      default: function FakeTurnstile({ onVerify }: { onVerify: (t: string) => void }) {
        const [n] = React.useState(() => ++mounts)
        React.useEffect(() => { onVerify(`token-${n}`) }, [n, onVerify])
        return <div data-testid="turnstile" />
      },
    }
  })
  vi.stubGlobal('fetch', fetchMock)
  const { default: Form } = await import('./ComingSoonForm')
  render(<Form repliesAfter={options.repliesAfter} />)
  fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Sam' } })
  fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'sam@example.com' } })
  fireEvent.change(screen.getByLabelText('Message'), { target: { value: 'Hello' } })
}

const sent = (call = 0) => JSON.parse(String(fetchMock.mock.calls[call][1].body))
const send = () => fireEvent.click(screen.getByRole('button', { name: /send message/i }))

describe('the hidden field', () => {
  it('is out of sight and reach for real visitors', async () => {
    await open()
    const field = document.querySelector('input[name="website"]') as HTMLInputElement

    expect(field).toBeTruthy()
    expect(field.tabIndex).toBe(-1)
    expect(field.getAttribute('autocomplete')).toBe('off')
    expect(field.closest('[aria-hidden="true"]')).toBeTruthy()
  })

})

describe('sending a message', () => {
  const thankYou = () => screen.queryByText('Message received')

  it('sends everything the visitor filled in and thanks them', async () => {
    fetchMock.mockResolvedValue({ ok: true, json: async () => ({ success: true }) })
    await open()
    fireEvent.change(screen.getByLabelText(/^Phone/), { target: { value: '555-123-4567' } })
    fireEvent.change(screen.getByLabelText(/^Event Date/), { target: { value: '2027-06-14' } })

    send()

    await waitFor(() => expect(thankYou()).not.toBeNull())
    // Someone using a screen reader hears that it was sent.
    // Focus moves just after the thank-you is drawn, so wait for it.
    await waitFor(() => expect(screen.getByRole('status')).toHaveFocus())
    expect(screen.queryByTestId('turnstile')).toBeNull()
    expect(fetchMock.mock.calls[0][0]).toBe('/api/coming-soon-inquiry')
    expect(sent()).toMatchObject({ name: 'Sam', email: 'sam@example.com', phone: '555-123-4567', eventDate: '2027-06-14', message: 'Hello', website: '' })
  })

  it('does not promise a reply "soon" while she is out of office', async () => {
    fetchMock.mockResolvedValue({ ok: true, json: async () => ({ success: true }) })
    await open({ repliesAfter: 'January 5' })

    send()

    expect(await screen.findByText(/after January 5\./)).toBeTruthy()
    expect(screen.queryByText(/\bsoon\b/)).toBeNull()
  })

  it('does not thank them when it was refused, and keeps what they wrote', async () => {
    fetchMock.mockResolvedValue({ ok: false, status: 500, json: async () => ({ error: 'Failed to send message. Please try again.' }) })
    await open()

    send()

    expect(await screen.findByRole('alert')).toHaveTextContent('Failed to send message')
    expect(thankYou()).toBeNull()
    expect(screen.getByLabelText('Message')).toHaveValue('Hello')
  })
})

describe('with a Turnstile site key', () => {
  it('does not send before the verification is done', async () => {
    vi.resetModules()
    vi.stubEnv('NEXT_PUBLIC_TURNSTILE_SITE_KEY', 'site-key')
    vi.doMock('@/app/components/Turnstile/Turnstile', () => ({ default: () => <div data-testid="turnstile" /> }))
    vi.stubGlobal('fetch', fetchMock)
    const { default: Form } = await import('./ComingSoonForm')
    render(<Form />)
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Sam' } })
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'sam@example.com' } })
    fireEvent.change(screen.getByLabelText('Message'), { target: { value: 'Hello' } })

    send()

    expect(await screen.findByRole('alert')).toHaveTextContent(/complete the verification/i)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  // A token works once; a retry after an error must not send the spent one.
  it('gets a fresh token for a retry after a refused message', async () => {
    fetchMock
      .mockResolvedValueOnce({ ok: false, status: 400, json: async () => ({ error: 'Verification failed. Please try again.' }) })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ success: true }) })
    await open({ siteKey: 'site-key' })

    send()
    expect(await screen.findByRole('alert')).toHaveTextContent(/verification failed/i)
    await waitFor(() => expect(screen.getByRole('button', { name: /send message/i })).not.toBeDisabled())
    send()

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2))
    expect(sent(0).turnstileToken).toBe('token-1')
    expect(sent(1).turnstileToken).toBe('token-2')
  })
})
