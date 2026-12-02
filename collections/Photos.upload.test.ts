import { describe, it, expect } from 'vitest'
import { Photos } from './Photos'

// Payload will otherwise fetch any web address sent in place of a file when a photo is created.
describe('Photos upload', () => {
  it('does not accept a web address instead of a file', () => {
    expect((Photos.upload as { pasteURL?: unknown }).pasteURL).toBe(false)
  })
})
