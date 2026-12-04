import { describe, it, expect } from 'vitest'
import { usableAlt } from './photoAlt'

// Alt text is filled in from the file name on upload. A camera name read aloud by a screen reader,
// or indexed by Google, tells the visitor nothing.
describe('photo descriptions', () => {
  it('treats a file or camera name as no description', () => {
    for (const alt of ['DSC04806', 'img_8425', 'RAW   1 of 1 (1)', 'Selfie 3', '431DDA4E C157 48DC AFDB C6F826EEA22D', '33a670fe5385c9919d4c2418d61a8d56', 'portrait-final.jpg', '   ', null]) {
      expect.soft(usableAlt(alt), String(alt)).toBeNull()
    }
  })

  it('keeps a real description', () => {
    for (const alt of ['Bride and groom laughing during their first dance.', 'Smith wedding first dance', 'Rough paper texture', 'Tynnell Hollins']) {
      expect.soft(usableAlt(`  ${alt} `), alt).toBe(alt)
    }
  })
})
