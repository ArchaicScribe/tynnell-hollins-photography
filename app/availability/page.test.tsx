import { describe, it, expect, vi, beforeEach } from 'vitest'

// What the Availability page hands the editor has to match what the site does with the same
// saved range: a range with no buffer values counts as buffered (2 days) on the site.

const findGlobal = vi.fn()
vi.mock('payload', () => ({
  getPayload: async () => ({ auth: async () => ({ user: { role: 'admin' } }), findGlobal }),
}))
vi.mock('@payload-config', () => ({ default: {} }))
vi.mock('next/headers', () => ({ headers: async () => new Headers() }))
vi.mock('next/navigation', () => ({ redirect: vi.fn() }))
vi.mock('./AvailabilityEditorClient', () => ({ AvailabilityEditorClient: () => null }))

const { default: AvailabilityPage } = await import('./page')

const saved = (more: Record<string, unknown>) => ({
  id: 'r1', internalLabel: 'Trip', startDate: '2027-01-05T00:00:00.000Z', endDate: '2027-01-07T00:00:00.000Z', customerMessage: 'Away', ...more,
})

async function rangesFor(row: Record<string, unknown>) {
  findGlobal.mockResolvedValue({ blockedRanges: [saved(row)] })
  const page = (await AvailabilityPage()) as { props: { initialRanges: Array<{ applyReturnBuffer: boolean; returnBufferDays: number }> } }
  return page.props.initialRanges[0]
}

beforeEach(() => {
  findGlobal.mockReset()
})

describe('the Availability page, recovery buffer', () => {
  it('shows a range with no buffer values as the 2 day buffer the site applies', async () => {
    const range = await rangesFor({ applyReturnBuffer: null, returnBufferDays: null })

    expect(range.applyReturnBuffer).toBe(true)
    expect(range.returnBufferDays).toBe(2)
  })

  it('shows a missing day count as 2 when the buffer is on', async () => {
    expect((await rangesFor({ applyReturnBuffer: true, returnBufferDays: null })).returnBufferDays).toBe(2)
  })

  it('keeps a buffer that was turned off', async () => {
    const range = await rangesFor({ applyReturnBuffer: false, returnBufferDays: 0 })

    expect(range.applyReturnBuffer).toBe(false)
    expect(range.returnBufferDays).toBe(0)
  })

  it('keeps the buffer that was chosen', async () => {
    const range = await rangesFor({ applyReturnBuffer: true, returnBufferDays: 5 })

    expect(range.applyReturnBuffer).toBe(true)
    expect(range.returnBufferDays).toBe(5)
  })
})
