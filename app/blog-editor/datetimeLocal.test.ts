import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import { isoToLocalInput, localInputToIso } from './datetimeLocal'

describe('datetime-local conversion', () => {
  const originalTz = process.env.TZ

  // Pin a timezone behind UTC so the bug (treating UTC clock time as local)
  // would be visible regardless of where the suite runs.
  beforeAll(() => { process.env.TZ = 'America/New_York' })
  afterAll(() => { process.env.TZ = originalTz })

  it('shows the publish time on her clock, and saves the same moment back', () => {
    // 15:30 UTC on 2026-11-10 is 10:30 in New York (EST, UTC-5).
    expect(isoToLocalInput('2026-11-10T15:30:00.000Z')).toBe('2026-11-10T10:30')
    expect(localInputToIso('2026-11-10T10:30')).toBe('2026-11-10T15:30:00.000Z')
  })

  it('handles missing or invalid values without throwing', () => {
    expect(isoToLocalInput('')).toBe('')
    expect(isoToLocalInput(null)).toBe('')
    expect(isoToLocalInput('garbage')).toBe('')
    expect(localInputToIso('')).toBeNull()
    expect(localInputToIso('garbage')).toBeNull()
  })
})
