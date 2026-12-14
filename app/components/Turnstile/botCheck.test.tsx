// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, act, cleanup, waitFor } from '@testing-library/react'

// The forms read the site key when they load, so it has to be there first.
vi.hoisted(() => { process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY = 'site-key' })

vi.mock('next/dynamic', () => ({ default: () => () => null }))

// A stand-in widget that hands out a new token each time one is put on the page.
let issued = 0
vi.mock('@/app/components/Turnstile/Turnstile', async () => {
  const { useEffect } = await import('react')
  return {
    default: function Widget({ onVerify }: { onVerify: (token: string) => void }) {
      useEffect(() => { onVerify(`token-${++issued}`) }, [onVerify])
      return null
    },
  }
})

import ContactForm from '@/app/(site)/contact/ContactForm'
import EmailSignupForm from '@/app/components/EmailSignup/EmailSignupForm'

const fetchMock = vi.fn()
beforeEach(() => {
  fetchMock.mockReset().mockImplementation(async () => new Response(JSON.stringify({ error: 'That date is blocked.' }), { status: 400 }))
  vi.stubGlobal('fetch', fetchMock)
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const sentToken = (call: number) => JSON.parse(String(fetchMock.mock.calls[call][1].body)).turnstileToken

// A token works once, and the server may spend it before it finds something else to refuse.
async function sendTwice(button: string) {
  for (const call of [1, 2]) {
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: button })) })
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(call))
    await screen.findByText('That date is blocked.')
  }
}

describe('trying again after a refusal', () => {
  it('sends a new token from the contact form', async () => {
    render(<ContactForm />)
    // A finished form, or it is not sent at all.
    const answers: [RegExp, string][] = [
      [/^Name/, 'Jane Doe'], [/^Email/, 'jane@example.com'], [/^Phone/, '5551234567'], [/^Preferred Contact/, 'Text'],
      [/^Type of Session/, 'Family'], [/^Desired Date/, '2027-06-14'], [/^Message/, 'Hello'],
    ]
    for (const [label, value] of answers) fireEvent.change(screen.getByLabelText(label), { target: { value } })
    await sendTwice('Send Inquiry')

    expect(sentToken(1)).toBeTruthy()
    expect(sentToken(1)).not.toBe(sentToken(0))
  })

  it('sends a new token from the email signup', async () => {
    render(<EmailSignupForm kind="newsletter" buttonText="Sign up" successMessage="Done." />)
    await sendTwice('Sign up')

    expect(sentToken(1)).toBeTruthy()
    expect(sentToken(1)).not.toBe(sentToken(0))
  })
})

describe('a bot check that cannot load', () => {
  const script = () => document.head.querySelector('script[src*="turnstile"]')

  it('says so, gives the email address, and tries again next time', async () => {
    const { default: Turnstile } = await vi.importActual<typeof import('./Turnstile')>('./Turnstile')
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const first = render(<Turnstile siteKey="site-key" onVerify={() => {}} />)
    await act(async () => { fireEvent.error(script()!) })

    expect(screen.getByRole('alert').textContent).toMatch(/could not load/i)
    expect(screen.getByRole('link').getAttribute('href')).toMatch(/^mailto:/)

    first.unmount()
    render(<Turnstile siteKey="site-key" onVerify={() => {}} />)
    expect(script()).not.toBeNull()
  })
})
