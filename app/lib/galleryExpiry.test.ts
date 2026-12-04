import { describe, it, expect, vi, afterEach } from 'vitest'
import { isGalleryExpired, daysUntilExpiry } from './galleryExpiry'

afterEach(() => {
  vi.useRealTimers()
})

describe('a gallery expiry date', () => {
  it('never closes a gallery that has none, or one that cannot be read', () => {
    for (const value of [null, undefined, '', 'not-a-date']) {
      expect.soft(isGalleryExpired(value), String(value)).toBe(false)
    }
  })

  // 9 pm on the 20th in Albuquerque is already the 21st on the server.
  it('leaves the gallery open through the studio evening of its last day', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-07-21T03:00:00Z'))

    expect(isGalleryExpired('2026-07-20T00:00:00.000Z')).toBe(false)
    expect(daysUntilExpiry('2026-07-20T00:00:00.000Z')).toBe(0)
  })

  it('closes the gallery once that day is over in the studio', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-07-21T06:00:01Z'))

    expect(isGalleryExpired('2026-07-20')).toBe(true)
  })

  // The reminder email goes out this many days ahead.
  it('counts the days left', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-07-20T12:00:00Z'))

    expect(daysUntilExpiry('2026-07-23')).toBe(3)
  })
})
