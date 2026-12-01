// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'

vi.mock('next/link', () => ({ default: ({ children, href }: { children: React.ReactNode; href: string }) => <a href={href}>{children}</a> }))

import { Dashboard } from './Dashboard'

const zone = process.env.TZ
// December 10 to 12, no return buffer, as the database returns it.
const range = { internalLabel: 'Winter break', startDate: '2026-12-10T00:00:00.000Z', endDate: '2026-12-12T00:00:00.000Z', applyReturnBuffer: false }

beforeEach(() => {
  process.env.TZ = 'America/Denver'
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.stubGlobal('fetch', vi.fn(async (url: string) =>
    new Response(JSON.stringify(String(url).includes('availability') ? { blockedRanges: [range] } : { docs: [] }), { status: 200 }),
  ))
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
  process.env.TZ = zone
})

// An evening, when the day in UTC has already moved on.
describe('dashboard time off, seen from a US time zone', () => {
  it.each([
    [9, 'Next unavailable Dec 10'],
    [10, 'Out of Office - returns Dec 12'],
    [12, 'Out of Office - returns Dec 12'],
    [13, 'Available for Bookings'],
  ])('on the evening of December %i', async (day, expected) => {
    vi.setSystemTime(new Date(2026, 11, day, 20, 0))
    render(<Dashboard />)

    expect(await screen.findByText(expected)).toBeTruthy()
  })
})
