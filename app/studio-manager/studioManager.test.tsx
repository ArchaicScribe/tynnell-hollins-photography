// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup } from '@testing-library/react'

vi.mock('next/link', () => ({
  default: ({ children, href, ...rest }: React.AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) => <a href={href} {...rest}>{children}</a>,
}))

const user = { current: { email: 'sam.lee@example.com', role: 'editor' } }
vi.mock('payload', () => ({ getPayload: async () => ({ auth: async () => ({ user: user.current }) }) }))
vi.mock('@payload-config', () => ({ default: {} }))
vi.mock('next/headers', () => ({ headers: async () => new Headers() }))
vi.mock('next/navigation', () => ({ redirect: vi.fn() }))

const readRevenue = vi.fn()
vi.mock('./revenue', async (original) => ({ ...(await original<typeof import('./revenue')>()), readRevenue }))

const { default: StudioManagerPage } = await import('./page')
const { StudioManagerClient } = await import('./StudioManagerClient')

const months = [{ label: 'Nov 2026', amount: 100 }, { label: 'Dec 2026', amount: 50 }]
const show = (props: Record<string, unknown> = {}) =>
  render(<StudioManagerClient name="Sam" userName="sam@example.com" revenue={{ months, problem: null }} {...props} />)
const bookingLinks = (c: HTMLElement) => c.querySelectorAll('a[href="/admin/globals/booking-settings"]')

beforeEach(() => readRevenue.mockReset().mockResolvedValue({ months, problem: null }))
afterEach(cleanup)

// Orders are for admins only; this screen showed an editor the same money.
describe('who sees the money', () => {
  it('gives an editor no revenue at all', async () => {
    user.current = { email: 'sam.lee@example.com', role: 'editor' }
    const page = await StudioManagerPage()

    expect(readRevenue).not.toHaveBeenCalled()
    expect(page.props.revenue).toBeNull()
    const { container } = render(page)
    expect(screen.queryByText('Total revenue')).toBeNull()
    expect(bookingLinks(container)).toHaveLength(0)
  })

  it('shows an admin the revenue and booking settings', async () => {
    user.current = { email: 'sam.lee@example.com', role: 'admin' }
    const { container } = render(await StudioManagerPage())

    expect(screen.getByText('$150.00')).toBeTruthy()
    expect(bookingLinks(container).length).toBeGreaterThan(0)
  })
})

describe('the revenue panel', () => {
  it('shows why there is no figure instead of showing zero', () => {
    show({ revenue: { months, problem: 'Could not read payments from Stripe.' } })

    expect(screen.getByRole('alert').textContent).toBe('Could not read payments from Stripe.')
    expect(screen.queryByText(/\$\d/)).toBeNull()
  })

  it('draws a single month without breaking the chart', () => {
    const { container } = show()
    fireEvent.click(screen.getByRole('button', { name: 'This month' }))

    expect(screen.getByText('$50.00')).toBeTruthy()
    expect(container.innerHTML).not.toContain('NaN')
  })

  it('greets by the time on this computer, not the server', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date(2026, 11, 1, 20, 0))
    show()

    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Good evening, Sam')
    expect(screen.getByText('Tuesday, December 1, 2026')).toBeTruthy()
    vi.useRealTimers()
  })
})
