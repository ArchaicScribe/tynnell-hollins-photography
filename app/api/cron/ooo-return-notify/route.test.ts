import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

process.env.CRON_SECRET = 'cron-secret'

const send = vi.fn()
const findGlobal = vi.fn()
const updateGlobal = vi.fn()
vi.mock('resend', () => ({ Resend: class { emails = { send } } }))
vi.mock('@payload-config', () => ({ default: {} }))
vi.mock('payload', () => ({ getPayload: async () => ({ findGlobal, updateGlobal }) }))

const { GET } = await import('./route')

const run = () => GET(new Request('https://example.test/api/cron/ooo-return-notify', { headers: { authorization: 'Bearer cron-secret' } }))

// A time off period as Payload returns it. With no buffer, the return day is the end day.
const range = (endDate: string, more: object = {}) => ({
  internalLabel: 'Autumn break',
  startDate: '2026-11-01T00:00:00.000Z',
  endDate: `${endDate}T00:00:00.000Z`,
  applyReturnBuffer: false,
  ...more,
})

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 11, 10, 9, 0))
  send.mockReset().mockResolvedValue({ data: { id: 'x' }, error: null })
  updateGlobal.mockReset()
})
afterEach(() => vi.useRealTimers())

const given = (...blockedRanges: object[]) => findGlobal.mockResolvedValue({ blockedRanges })

describe('the "you are back" reminder', () => {
  it('is sent on the return day and not sent again', async () => {
    given(range('2026-12-10'))
    await run()

    expect(send).toHaveBeenCalledTimes(1)
    expect(updateGlobal.mock.calls[0][0].data.blockedRanges[0].notificationSent).toBe(true)
  })

  // The job runs once a day. A missed run or a refused email used to lose the reminder.
  it('is sent late when the return day was missed', async () => {
    given(range('2026-12-07'))
    await run()

    expect(send).toHaveBeenCalledTimes(1)
    expect(send.mock.calls[0][0].html).toContain('December 7, 2026')
  })

  it.each([
    ['before the return day', range('2026-12-11')],
    ['more than a week late', range('2026-12-02')],
    ['already sent', range('2026-12-10', { notificationSent: true })],
  ])('is not sent %s', async (_when, period) => {
    given(period)
    await run()

    expect(send).not.toHaveBeenCalled()
  })

  it('waits for the return buffer to end', async () => {
    given(range('2026-12-09', { applyReturnBuffer: true, returnBufferDays: 2 }))
    await run()

    expect(send).not.toHaveBeenCalled()
  })

  it('writes the period name safely', async () => {
    given(range('2026-12-10', { internalLabel: 'Break <b>' }))
    await run()

    expect(send.mock.calls[0][0].html).toContain('Break &lt;b&gt;')
    expect(send.mock.calls[0][0].subject).toBe("You're back: Break <b> has ended")
  })

  it('tries again tomorrow when the email is refused', async () => {
    send.mockResolvedValue({ data: null, error: { message: 'refused' } })
    given(range('2026-12-10'))
    await run()

    expect(updateGlobal).not.toHaveBeenCalled()
  })
})
