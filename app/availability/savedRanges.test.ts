import { describe, it, expect } from 'vitest'
import { extractSavedRanges } from './savedRanges'

const sent = [{ internalLabel: 'new trip' }]

// After saving, the away dates screen shows what came back. Showing an empty list by mistake
// would wipe her dates on the next save.
describe('extractSavedRanges', () => {
  it('shows the ranges as the database saved them', () => {
    const saved = [{ id: 'a', internalLabel: 'old trip' }, { id: 'b', internalLabel: 'new trip' }]

    expect(extractSavedRanges({ message: 'Updated.', result: { blockedRanges: saved } }, sent)).toEqual(saved)
  })

  it('keeps what she typed when the answer cannot be read', () => {
    for (const answer of [{ message: 'Updated.', result: {} }, null, 'nope']) {
      expect.soft(extractSavedRanges(answer, sent), JSON.stringify(answer)).toEqual(sent)
    }
  })

  it('shows an empty list when that is what was saved', () => {
    expect(extractSavedRanges({ message: 'ok', result: { blockedRanges: [] } }, sent)).toEqual([])
  })
})
