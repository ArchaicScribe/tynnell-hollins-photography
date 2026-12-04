// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, fireEvent, act, cleanup } from '@testing-library/react'
import { isValidElement, type ReactNode } from 'react'

const find = vi.fn()
const globals: Record<string, unknown> = {}
vi.mock('payload', () => ({ getPayload: async () => ({ find, findGlobal: async ({ slug }: { slug: string }) => globals[slug] ?? {} }) }))
vi.mock('@payload-config', () => ({ default: {} }))
vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams() }))

const { default: BookClient } = await import('./BookClient')
const { default: BookPage } = await import('./page')

afterEach(() => {
  delete globals.availability
  cleanup()
  vi.unstubAllGlobals()
})

function propsOf(node: ReactNode, type: unknown): Record<string, unknown> | null {
  if (Array.isArray(node)) return node.reduce<Record<string, unknown> | null>((hit, child) => hit ?? propsOf(child, type), null)
  if (!isValidElement<{ children?: ReactNode }>(node)) return null
  return node.type === type ? (node.props as Record<string, unknown>) : propsOf(node.props.children, type)
}

describe('booking', () => {
  // Checkout refuses an amount of 0, so offering it only leads to an error.
  it('offers no package that has nothing to pay', async () => {
    find.mockResolvedValue({ docs: [{ id: 1, title: 'Free', depositAmount: 0 }, { id: 2, title: 'Portrait', depositAmount: 100 }] })

    const props = propsOf(await BookPage(), BookClient)

    expect((props!.packages as { title: string }[]).map((p) => p.title)).toEqual(['Portrait'])
  })

  // The Back button from Stripe can restore the page exactly as it was left.
  it('can pay again after coming back from the payment page', async () => {
    Element.prototype.scrollIntoView = vi.fn()
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ url: '#stripe' }), { status: 200 })))
    render(<BookClient packages={[{ id: '1', title: 'Portrait', depositAmount: 100 }]} minDate="2027-01-01" maxDate="2027-12-31" />)
    fireEvent.click(screen.getByRole('button', { name: 'Book This Session' }))
    fireEvent.change(screen.getByLabelText(/Your Name/), { target: { value: 'Jane' } })
    fireEvent.change(screen.getByLabelText(/Email Address/), { target: { value: 'jane@example.com' } })
    fireEvent.change(screen.getByLabelText(/Desired Session Date/), { target: { value: '2027-02-01' } })
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Pay $100 Deposit' })) })
    expect(screen.queryByRole('button', { name: 'Pay $100 Deposit' })).toBeNull()

    act(() => { window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })) })

    expect(screen.getByRole('button', { name: 'Pay $100 Deposit' })).toBeEnabled()
  })
})

describe('booking while she is away', () => {
  // Otherwise a client pays a deposit without knowing she cannot answer yet.
  it('shows her away message before they pay', async () => {
    globals.availability = { blockedRanges: [{ startDate: '2000-01-01', endDate: '2999-01-01', customerMessage: 'I am away until spring.' }] }
    find.mockResolvedValue({ docs: [{ id: 1, title: 'Portrait', depositAmount: 100 }] })

    render(await BookPage())

    expect(screen.getByRole('note', { name: 'Availability notice' })).toHaveTextContent('I am away until spring.')
  })
})

describe('booking with nothing to book yet', () => {
  const show = async (docs: Record<string, unknown>[]) => {
    find.mockResolvedValue({ docs })
    render(await BookPage())
  }
  const deposit = () => screen.queryByText(/A deposit secures your date/)
  const services = () => screen.queryByRole('link', { name: 'View Services' })

  it('says nothing about a deposit, and does not send people to an empty Services page', async () => {
    await show([])

    expect(deposit()).toBeNull()
    expect(services()).toBeNull()
    expect(screen.getByRole('link', { name: 'Send an Inquiry' })).toBeInTheDocument()
  })

  it('links to Services when there are some, even with no deposit to pay', async () => {
    await show([{ id: 1, title: 'Weddings', depositAmount: null }])

    expect(services()).toHaveAttribute('href', '/services')
    expect(deposit()).toBeNull()
  })

  it('explains the deposit once there is a package to pay for', async () => {
    await show([{ id: 2, title: 'Portrait', depositAmount: 100 }])

    expect(deposit()).toBeInTheDocument()
  })
})
