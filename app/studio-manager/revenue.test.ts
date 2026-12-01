import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

const list = vi.fn()
vi.mock('stripe', () => ({
  default: class {
    paymentIntents = { list }
  },
}))

const { readRevenue, lastTwelveMonths } = await import('./revenue')

const paid = (day: string, cents: number, refunded = 0) => ({
  id: `pi_${day}`,
  status: 'succeeded',
  created: Date.parse(`${day}T12:00:00Z`) / 1000,
  amount_received: cents,
  latest_charge: { amount_refunded: refunded },
})
const total = (months: { amount: number }[]) => months.reduce((sum, m) => sum + m.amount, 0)

beforeEach(() => {
  list.mockReset()
  vi.stubEnv('STRIPE_SECRET_KEY', 'sk_test_x')
  vi.spyOn(console, 'error').mockImplementation(() => {})
})
afterEach(() => {
  vi.unstubAllEnvs()
  vi.restoreAllMocks()
})

describe('studio revenue', () => {
  // Stepping back by month from the 31st skipped the shorter months.
  it('covers twelve different months even on the last day of a long month', () => {
    const labels = lastTwelveMonths(new Date(2026, 11, 31)).map((m) => m.label)

    expect(new Set(labels).size).toBe(12)
    expect(labels[0]).toBe('Jan 2026')
    expect(labels[11]).toBe('Dec 2026')
  })

  it('counts what was kept, not what was refunded', async () => {
    list.mockResolvedValue({ data: [paid('2026-11-10', 30000), paid('2026-11-11', 20000, 20000), paid('2026-12-01', 10000, 2500)], has_more: false })

    const { months, problem } = await readRevenue(new Date(2026, 11, 15))

    expect(problem).toBeNull()
    expect(total(months)).toBe(375)
    expect(list.mock.calls[0][0].expand).toEqual(['data.latest_charge'])
  })

  it('says so when Stripe cannot be read', async () => {
    list.mockRejectedValue(new Error('network'))

    expect((await readRevenue(new Date())).problem).toMatch(/Could not read payments/)
  })

  it.each(['', 'placeholder_key'])('says so when payments are not connected (%j)', async (key) => {
    vi.stubEnv('STRIPE_SECRET_KEY', key)

    expect((await readRevenue(new Date())).problem).toMatch(/not connected/)
    expect(list).not.toHaveBeenCalled()
  })
})
