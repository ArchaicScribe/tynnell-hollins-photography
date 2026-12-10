// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'

// The address box loads Google Maps; a plain input stands in for it.
vi.mock('next/dynamic', () => ({
  default: () => function Place({ id, value, onChange }: { id: string; value: string; onChange: (v: string) => void }) {
    return <input id={id} value={value} onChange={(e) => onChange(e.target.value)} />
  },
}))

import ContactForm from './ContactForm'

const fetchMock = vi.fn()
const reply = (status: number, body: object) => fetchMock.mockResolvedValue(new Response(JSON.stringify(body), { status }))
const type = (label: RegExp, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } })
const send = () => fireEvent.click(screen.getByRole('button', { name: 'Send Inquiry' }))

beforeEach(() => {
  fetchMock.mockReset()
  vi.stubGlobal('fetch', fetchMock)
})
afterEach(() => vi.unstubAllGlobals())

describe('the long contact form', () => {
  const typed = {
    name: 'Jane Doe', email: 'jane@example.com', phone: '555-123-4567', contactPreference: 'Text', sessionType: 'Family',
    date: '2027-06-14', location: 'Taos', message: 'Hello there', howHeard: 'Google',
  }
  const fill = () => {
    type(/^Name/, typed.name)
    type(/^Email/, typed.email)
    type(/^Phone/, typed.phone)
    type(/^Preferred Contact/, typed.contactPreference)
    type(/^Type of Session/, typed.sessionType)
    type(/^Desired Date/, typed.date)
    type(/^Location/, typed.location)
    type(/^Message/, typed.message)
    type(/^How did you hear/, typed.howHeard)
  }

  it('sends everything the visitor typed and thanks them', async () => {
    reply(200, { success: true })
    render(<ContactForm />)
    fill()

    send()

    expect(await screen.findByText('Thank you.')).toBeInTheDocument()
    expect(fetchMock.mock.calls[0][0]).toBe('/api/contact')
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toMatchObject({ ...typed, website: '' })
  })

  it('does not promise a reply in 48 hours while she is away', async () => {
    reply(200, { success: true, awayMessage: 'I am away until May 3.' })
    render(<ContactForm />)
    fill()

    send()

    expect(await screen.findByRole('status')).toHaveTextContent('I am away until May 3.')
    expect(screen.getByRole('status')).not.toHaveTextContent('48 hours')
  })

  it('points out a mistake without sending, so it does not use up one of the hourly tries', () => {
    render(<ContactForm />)
    fill()
    type(/^Message/, '  ')
    send()
    expect(screen.getByRole('alert')).toHaveTextContent('Please fill in the fields marked with an asterisk.')

    type(/^Message/, typed.message)
    type(/^Email/, 'jane@example')
    send()
    expect(screen.getByRole('alert')).toHaveTextContent('Please check your email address.')
    // The old message goes once the only thing left is the phone number.
    type(/^Email/, typed.email)
    type(/^Phone/, '12')
    send()
    expect(screen.queryByText('Please check your email address.')).toBeNull()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('keeps what was typed and gives another way to reach her when sending fails', async () => {
    reply(500, { error: 'Failed' })
    render(<ContactForm />)
    fill()

    send()

    expect(await screen.findByRole('alert')).toHaveTextContent(/something went wrong/i)
    expect(screen.getByRole('link').getAttribute('href')).toMatch(/^mailto:/)
    expect(screen.getByLabelText(/^Message/)).toHaveValue(typed.message)
    expect(screen.queryByText('Thank you.')).toBeNull()
  })
})
