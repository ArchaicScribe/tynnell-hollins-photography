// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'

// The landing page is all a visitor sees before launch: it says when she is away, and it has to
// come up with its inquiry form even when the database does not answer.

const findGlobal = vi.fn()
vi.mock('payload', () => ({ getPayload: async () => ({ findGlobal }) }))
vi.mock('@payload-config', () => ({ default: {} }))
vi.mock('./ComingSoonForm', () => ({ default: ({ repliesAfter }: { repliesAfter?: string }) => <form aria-label="Inquiry" data-replies-after={repliesAfter} /> }))

import ComingSoonPage from './page'

beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(new Date('2026-12-07T19:00:00Z'))
})

afterEach(() => {
  cleanup()
  findGlobal.mockReset()
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('the landing page', () => {
  const timeOff = {
    blockedRanges: [{ internalLabel: 'Private note', startDate: '2026-12-15', endDate: '2027-01-05' }],
  }

  it('tells someone writing before her time off that only later inquiries wait', async () => {
    findGlobal.mockResolvedValue(timeOff)

    render(await ComingSoonPage())

    expect(screen.getByRole('note').textContent).toContain('December 15, 2026 to January 5, 2027')
    expect(screen.getByRole('note').textContent).toContain('from December 15')
    expect(screen.getByRole('note').textContent).toContain('after January 5.')
    expect(screen.queryByText(/Private note/)).toBeNull()
    expect(screen.getByRole('form', { name: 'Inquiry' }).dataset.repliesAfter).toBeUndefined()
  })

  it('says every inquiry waits from her first day away', async () => {
    vi.setSystemTime(new Date('2026-12-15T19:00:00Z'))
    findGlobal.mockResolvedValue(timeOff)

    render(await ComingSoonPage())

    expect(screen.getByRole('note').textContent).not.toContain('from December 15')
    expect(screen.getByRole('note').textContent).toContain('after January 5.')
    expect(screen.getByRole('form', { name: 'Inquiry' }).dataset.repliesAfter).toBe('January 5')
  })

  it('still comes up with the form when her time off cannot be read', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    findGlobal.mockRejectedValue(new Error('database asleep'))

    render(await ComingSoonPage())

    expect(screen.getByRole('form', { name: 'Inquiry' })).toBeTruthy()
    expect(screen.queryByRole('note')).toBeNull()
  })
})