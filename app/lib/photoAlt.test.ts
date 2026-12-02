import { describe, it, expect } from 'vitest'
import { usableAlt } from './photoAlt'

// A photo's alt text is filled in from its file name on upload. A camera name read aloud by a
// screen reader ("D S C 0 4 8 0 6") or indexed by Google tells the visitor nothing, so the site
// treats it as no description at all and uses a better fallback where there is one.

describe('usableAlt', () => {
  it.each([
    'DSC04806',
    'DSC04806 1',
    'IMG 8425',
    'img_8425',
    'DSCF1234',
    'RAW   1 of 1 (1)',
    'RAW   6 of 19',
    'Selfie 3',
    'Unnamed',
    'untitled 2',
    'Screenshot 2026 11 01',
    '431DDA4E C157 48DC AFDB C6F826EEA22D',
    '33a670fe5385c9919d4c2418d61a8d56',
    'portrait-final.jpg',
    'photo.PNG',
    '   ',
    '',
  ])('treats %j as no description', (alt) => {
    expect(usableAlt(alt)).toBeNull()
  })

  it.each([
    'Bride and groom laughing during their first dance at an outdoor reception.',
    'Smith wedding first dance',
    'Rough paper texture',
    'Tynnell Hollins',
    'Family of four on a trail at sunrise',
  ])('keeps %j', (alt) => {
    expect(usableAlt(alt)).toBe(alt)
  })

  it('trims a real description', () => {
    expect(usableAlt('  Two brides at the altar  ')).toBe('Two brides at the altar')
  })

  it('gives nothing for a missing value', () => {
    expect(usableAlt(null)).toBeNull()
    expect(usableAlt(undefined)).toBeNull()
    expect(usableAlt(42)).toBeNull()
  })
})
