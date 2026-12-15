// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, cleanup, screen } from '@testing-library/react'

const stripe = vi.hoisted(() => ({ retrieve: vi.fn() }))
vi.mock('stripe', () => ({ default: class { checkout = { sessions: { retrieve: stripe.retrieve } } } }))
vi.mock('next/navigation', () => ({ redirect: (to: string) => { throw new Error(`sent to ${to}`) } }))

import BookSuccessPage from './page'

// The address Stripe sends a client back to. Anyone can type it.
const visit = async (sessionId?: string) =>
  render(await BookSuccessPage({ searchParams: Promise.resolve(sessionId ? { session_id: sessionId } : {}) }))
const saysReceived = () => screen.queryByRole('heading', { name: /deposit received/i }) !== null

beforeEach(() => {
  vi.stubEnv('STRIPE_SECRET_KEY', 'sk_test_dummy')
  stripe.retrieve.mockReset()
})
afterEach(() => {
  cleanup()
  vi.unstubAllEnvs()
  vi.restoreAllMocks()
})

describe('coming back from the booking checkout', () => {
  it('tells a client who paid that the deposit was received', async () => {
    stripe.retrieve.mockResolvedValue({ status: 'complete', payment_status: 'paid' })
    await visit('cs_test_paid')
    expect(saysReceived()).toBe(true)
  })

  it('sends someone with no finished checkout to the booking page', async () => {
    await expect(visit()).rejects.toThrow('sent to /book')

    stripe.retrieve.mockRejectedValue(Object.assign(new Error('No such checkout.session'), { code: 'resource_missing' }))
    await expect(visit('cs_test_made_up')).rejects.toThrow('sent to /book')

    stripe.retrieve.mockResolvedValue({ status: 'open', payment_status: 'unpaid' })
    await expect(visit('cs_test_abandoned')).rejects.toThrow('sent to /book')
  })

  it('does not ask Stripe about an address that cannot be a checkout, and never says confirming for it', async () => {
    // Stripe answers a malformed id with an error that is not "not found", which would show a
    // stranger "Confirming Your Payment", and every typed address would spend a call from the
    // same allowance the booking checkout uses.
    stripe.retrieve.mockRejectedValue(new Error('Invalid string'))
    for (const junk of ['abc', 'cs_test_', 'cs_test_' + 'a'.repeat(500), 'cs_test_a b', '../../x']) {
      await expect(visit(junk)).rejects.toThrow('sent to /book')
    }
    expect(stripe.retrieve).not.toHaveBeenCalled()
  })

  it('does not call money received while it is still being confirmed', async () => {
    // A bank payment: the checkout is finished, the money is not in yet.
    stripe.retrieve.mockResolvedValue({ status: 'complete', payment_status: 'unpaid' })
    await visit('cs_test_bank')
    expect(saysReceived()).toBe(false)
    expect(screen.getByRole('heading', { name: /confirming your payment/i })).toBeInTheDocument()
    cleanup()

    // Stripe cannot be asked: a client who did pay must not be turned away.
    vi.spyOn(console, 'error').mockImplementation(() => {})
    stripe.retrieve.mockRejectedValue(new Error('connection reset'))
    await visit('cs_test_paid')
    expect(saysReceived()).toBe(false)
    expect(screen.getByRole('heading', { name: /confirming your payment/i })).toBeInTheDocument()
  })
})
