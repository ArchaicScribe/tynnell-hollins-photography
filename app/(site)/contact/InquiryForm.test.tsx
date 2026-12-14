// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import InquiryForm from './InquiryForm'

const fetchMock = vi.fn()

beforeEach(() => {
  fetchMock.mockReset()
  fetchMock.mockResolvedValue(new Response(JSON.stringify({ success: true }), { status: 200 }))
  vi.stubGlobal('fetch', fetchMock)
})
afterEach(() => vi.unstubAllGlobals())

function sentBody() {
  return JSON.parse(String(fetchMock.mock.calls[0][1].body))
}

describe('InquiryForm - wedding', () => {
  it('sends everything the visitor typed to /api/contact and thanks them', async () => {
    const user = userEvent.setup()
    render(<InquiryForm kind="wedding" />)

    await user.type(screen.getByLabelText(/^Name/i), 'Ana Reyes')
    await user.type(screen.getByLabelText(/^Email/i), 'ana@example.com')
    await user.type(screen.getByLabelText(/Partner.s name/i), 'Sam Ortiz')
    await user.type(screen.getByLabelText(/Wedding date/i), '2027-06-14')
    await user.type(screen.getByLabelText(/Wedding location/i), 'Taos')
    await user.type(screen.getByLabelText(/Message/i), 'We are getting married!')
    await user.click(screen.getByRole('button', { name: 'Send Inquiry' }))

    expect(await screen.findByText('Thank you.')).toBeInTheDocument()
    expect(fetchMock.mock.calls[0][0]).toBe('/api/contact')
    expect(sentBody()).toMatchObject({ kind: 'wedding', name: 'Ana Reyes', email: 'ana@example.com', partnerName: 'Sam Ortiz', date: '2027-06-14', location: 'Taos', message: 'We are getting married!', website: '' })
  })

  it('does not promise a reply in 48 hours while she is away', async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ success: true, awayMessage: 'I am away until May 3.' }), { status: 200 }))
    const user = userEvent.setup()
    render(<InquiryForm kind="wedding" />)

    await user.type(screen.getByLabelText(/^Name/i), 'Ana')
    await user.type(screen.getByLabelText(/^Email/i), 'ana@example.com')
    await user.type(screen.getByLabelText(/Partner.s name/i), 'Sam')
    await user.type(screen.getByLabelText(/Message/i), 'Hi')
    await user.click(screen.getByRole('button', { name: 'Send Inquiry' }))

    expect(await screen.findByRole('status')).toHaveTextContent('I am away until May 3.')
    expect(screen.getByRole('status')).not.toHaveTextContent('48 hours')
  })

  it('shows the server message when it rejects the inquiry', async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ error: 'That date is blocked.' }), { status: 400 }))
    const user = userEvent.setup()
    render(<InquiryForm kind="wedding" />)

    await user.type(screen.getByLabelText(/^Name/i), 'Ana')
    await user.type(screen.getByLabelText(/^Email/i), 'ana@example.com')
    await user.type(screen.getByLabelText(/Partner.s name/i), 'Sam')
    await user.type(screen.getByLabelText(/Message/i), 'Hi')
    await user.click(screen.getByRole('button', { name: 'Send Inquiry' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('That date is blocked.')
  })

  it('points out a mistake without sending, so it does not use up one of the hourly tries', async () => {
    const user = userEvent.setup()
    render(<InquiryForm kind="wedding" />)
    const press = () => user.click(screen.getByRole('button', { name: 'Send Inquiry' }))

    await user.type(screen.getByLabelText(/^Name/i), 'Ana')
    await press()
    expect(screen.getByRole('alert')).toHaveTextContent('Please fill in your name, email and a message.')

    await user.type(screen.getByLabelText(/^Email/i), 'ana@example')
    await user.type(screen.getByLabelText(/Partner.s name/i), 'Sam')
    await user.type(screen.getByLabelText(/Message/i), 'Hi')
    await press()
    expect(screen.getByRole('alert')).toHaveTextContent('Please check your email address.')
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('keeps the honeypot field hidden from people and screen readers', () => {
    const { container } = render(<InquiryForm kind="wedding" />)

    const trap = container.querySelector('input[name="website"]')
    expect(trap).not.toBeNull()
    expect(trap!.closest('[aria-hidden="true"]')).not.toBeNull()
  })

  it('only lets the visitor pick a date inside her booking window', () => {
    render(<InquiryForm kind="wedding" minDate="2027-01-01" maxDate="2028-01-01" />)

    expect(screen.getByLabelText(/Wedding date/i)).toHaveAttribute('min', '2027-01-01')
    expect(screen.getByLabelText(/Wedding date/i)).toHaveAttribute('max', '2028-01-01')
  })
})

describe('InquiryForm - visitor chooses', () => {
  it('starts on the wedding form and switches to the portrait form, then posts that kind', async () => {
    const user = userEvent.setup()
    render(<InquiryForm kind="choice" />)

    expect(screen.getByRole('tab', { name: 'Wedding inquiry' })).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByLabelText(/Partner.s name/i)).toBeInTheDocument()

    await user.click(screen.getByRole('tab', { name: 'Portrait inquiry' }))
    expect(screen.getByRole('tab', { name: 'Portrait inquiry' })).toHaveAttribute('aria-selected', 'true')
    expect(screen.queryByLabelText(/Partner.s name/i)).toBeNull()

    await user.type(screen.getByLabelText(/^Name/i), 'Ana')
    await user.type(screen.getByLabelText(/^Email/i), 'ana@example.com')
    await user.selectOptions(screen.getByLabelText(/Which session/i), 'Newborn')
    await user.type(screen.getByLabelText(/Message/i), 'Hi')
    await user.click(screen.getByRole('button', { name: 'Send Inquiry' }))

    await waitFor(() => expect(fetchMock).toHaveBeenCalled())
    expect(sentBody()).toMatchObject({ kind: 'portrait', sessionType: 'Newborn' })
  })
})

// The wedding / portrait switch is a tab list, so it follows the tabs pattern: only the
// selected tab is in the Tab order, the arrow keys move between tabs, and each tab names
// the panel it controls.
describe('InquiryForm - the tabs are keyboard and screen reader friendly', () => {
  const wedding = () => screen.getByRole('tab', { name: 'Wedding inquiry' })
  const portrait = () => screen.getByRole('tab', { name: 'Portrait inquiry' })

  it('lets a keyboard user move between the two forms with the arrow keys, Home and End', async () => {
    const user = userEvent.setup()
    render(<InquiryForm kind="choice" />)
    expect(portrait()).toHaveAttribute('tabindex', '-1')

    wedding().focus()
    await user.keyboard('{ArrowRight}')
    expect(portrait()).toHaveAttribute('aria-selected', 'true')
    expect(portrait()).toHaveFocus()
    expect(wedding()).toHaveAttribute('tabindex', '-1')

    await user.keyboard('{ArrowRight}')
    expect(wedding()).toHaveAttribute('aria-selected', 'true')
    await user.keyboard('{ArrowLeft}')
    expect(portrait()).toHaveAttribute('aria-selected', 'true')
    await user.keyboard('{Home}')
    expect(wedding()).toHaveFocus()
    await user.keyboard('{End}')
    expect(portrait()).toHaveAttribute('aria-selected', 'true')
  })

  it('tells a screen reader which form is chosen and where it is', async () => {
    const user = userEvent.setup()
    render(<InquiryForm kind="choice" />)
    const panel = screen.getByRole('tabpanel')
    expect(wedding()).toHaveAttribute('aria-controls', panel.id)
    expect(panel).toContainElement(screen.getByRole('button', { name: 'Send Inquiry' }))

    await user.click(portrait())

    expect(screen.getByRole('tabpanel')).toHaveAttribute('aria-labelledby', portrait().id)
  })

  it('stays on the form being sent while the request is in flight', async () => {
    fetchMock.mockReturnValue(new Promise<Response>(() => {}))
    const user = userEvent.setup()
    render(<InquiryForm kind="choice" />)
    await user.type(screen.getByLabelText(/^Name/i), 'Ana')
    await user.type(screen.getByLabelText(/^Email/i), 'ana@example.com')
    await user.type(screen.getByLabelText(/Partner.s name/i), 'Sam')
    await user.type(screen.getByLabelText(/Message/i), 'Hi')
    await user.click(screen.getByRole('button', { name: 'Send Inquiry' }))

    await user.click(portrait())
    wedding().focus()
    await user.keyboard('{ArrowRight}')

    expect(wedding()).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByRole('button', { name: /Sending/ })).toBeDisabled()
  })

  // The labels point at ids, so two forms sharing one would send typing to the wrong box.
  it('keeps every id unique on a page with two forms', () => {
    const { container } = render(<><InquiryForm kind="choice" /><InquiryForm kind="choice" /></>)

    const ids = [...container.querySelectorAll('[id]')].map((e) => e.id)
    expect(new Set(ids).size).toBe(ids.length)
  })
})

describe('InquiryForm - Turnstile token is single use', () => {
  it('gets a fresh token after a rejected submission, not the spent one', async () => {
    vi.resetModules()
    vi.stubEnv('NEXT_PUBLIC_TURNSTILE_SITE_KEY', 'site-key')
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
    const { default: Form } = await import('./InquiryForm')
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ error: 'That date is blocked.' }), { status: 400 }))
    const user = userEvent.setup()
    render(<Form kind="wedding" />)

    await user.type(screen.getByLabelText(/^Name/i), 'Ana')
    await user.type(screen.getByLabelText(/^Email/i), 'ana@example.com')
    await user.type(screen.getByLabelText(/Partner.s name/i), 'Sam')
    await user.type(screen.getByLabelText(/Message/i), 'Hi')
    await user.click(screen.getByRole('button', { name: 'Send Inquiry' }))
    await screen.findByRole('alert')
    await user.click(screen.getByRole('button', { name: 'Send Inquiry' }))

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2))
    expect(JSON.parse(String(fetchMock.mock.calls[0][1].body)).turnstileToken).toBe('token-1')
    expect(JSON.parse(String(fetchMock.mock.calls[1][1].body)).turnstileToken).toBe('token-2')
    vi.doUnmock('@/app/components/Turnstile/Turnstile')
    vi.unstubAllEnvs()
  })
})
