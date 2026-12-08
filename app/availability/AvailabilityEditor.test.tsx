// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, act, cleanup, within } from '@testing-library/react'
import { AvailabilityEditorClient, type Range } from './AvailabilityEditorClient'

const zone = process.env.TZ
const sent = vi.fn()

// A period as the page loads it: calendar days stored as midnight UTC.
const period = (more: Partial<Range> = {}): Range => ({
  id: 'a',
  internalLabel: 'Winter break',
  startDate: '2026-12-10T00:00:00.000Z',
  endDate: '2026-12-12T00:00:00.000Z',
  applyReturnBuffer: false,
  returnBufferDays: 0,
  customerMessage: 'Away until {returnDate}.',
  notificationSent: true,
  ...more,
})

// The tests run as the studio does: in a time zone behind UTC, on a given morning.
const on = (day: number) => vi.setSystemTime(new Date(2026, 11, day, 9, 0))

beforeEach(() => {
  process.env.TZ = 'America/Denver'
  vi.useFakeTimers({ toFake: ['Date'] })
  sent.mockReset()
  vi.stubGlobal('fetch', vi.fn(async (_url: string, init?: RequestInit) => {
    const body = JSON.parse(String(init?.body))
    sent(body)
    return new Response(JSON.stringify({ result: body }), { status: 200 })
  }))
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
  process.env.TZ = zone
})

const badge = () => screen.getByText(/^(Active|Upcoming|Past)$/).textContent

describe('time off: dates in a US time zone', () => {
  it.each([
    [9, 'Upcoming'],
    [10, 'Active'],
    [12, 'Active'],
    [13, 'Past'],
  ])('on December %i a December 10 to 12 period is %s', (day, expected) => {
    on(day)
    render(<AvailabilityEditorClient initialRanges={[period()]} />)

    expect(badge()).toBe(expected)
  })

  it('shows the return date after the buffer', () => {
    on(11)
    render(<AvailabilityEditorClient initialRanges={[period({ applyReturnBuffer: true, returnBufferDays: 2 })]} />)

    expect(screen.getByText(/back Dec 15, 2026/)).toBeTruthy()
    expect(screen.getByText(/returns Dec 15, 2026/)).toBeTruthy()
  })
})

const editAndSave = async (field: () => HTMLElement, value: string) => {
  fireEvent.click(screen.getByRole('button', { name: 'Edit Winter break' }))
  fireEvent.change(field(), { target: { value } })
  fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))
  await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Save Changes' })) })
  return sent.mock.calls[0][0].blockedRanges[0] as Range
}
const byId = (id: string) => () => document.getElementById(id) as HTMLElement

describe('time off: the return reminder', () => {
  // The daily job skips any period already marked as notified.
  it('is due again when a period is moved', async () => {
    on(1)
    render(<AvailabilityEditorClient initialRanges={[period()]} />)

    expect((await editAndSave(byId('avail-end'), '2026-12-20')).notificationSent).toBe(false)
  })

  it('stays sent when only the name changes', async () => {
    on(1)
    render(<AvailabilityEditorClient initialRanges={[period()]} />)

    expect((await editAndSave(byId('avail-label'), 'Holiday break')).notificationSent).toBe(true)
  })
})

describe('time off: a save that does not go through', () => {
  // Showing it as saved would leave clients able to book the days she thinks are blocked.
  it('says so, and still offers to save', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 500 })))
    on(1)
    render(<AvailabilityEditorClient initialRanges={[period()]} />)
    fireEvent.click(screen.getByRole('button', { name: 'Delete Winter break' }))

    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Save Changes' })) })

    expect(screen.getByRole('alert').textContent).toBe('Save failed. Please try again.')
    expect(screen.queryByText('Saved')).toBeNull()
    expect((screen.getByRole('button', { name: 'Save Changes' }) as HTMLButtonElement).disabled).toBe(false)
  })
})

describe('time off: leaving the page', () => {
  const leaving = () => {
    const event = new Event('beforeunload', { cancelable: true })
    window.dispatchEvent(event)
    return event.defaultPrevented
  }

  it('warns while a change is unsaved, and not otherwise', async () => {
    on(1)
    render(<AvailabilityEditorClient initialRanges={[period()]} />)
    expect(leaving()).toBe(false)

    fireEvent.click(screen.getByRole('button', { name: 'Delete Winter break' }))
    expect(leaving()).toBe(true)

    await act(async () => { fireEvent.click(within(document.body).getByRole('button', { name: 'Save Changes' })) })
    expect(leaving()).toBe(false)
  })
})
