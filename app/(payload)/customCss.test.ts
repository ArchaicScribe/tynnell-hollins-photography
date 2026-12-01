import { describe, it, expect } from 'vitest'
import { contrast } from '../../test/studioColours'

// Payload numbers its colours from the page background (0) to the text end (800 and up). Its
// main buttons are filled with 800 and lettered with 0, quieter text such as "Last Modified"
// is written in 500, and typed or highlighted text in 1000. The studio theme had set all
// three to dark greys, so they could not be read.
describe('studio theme', () => {
  it('letters the main buttons readably', () => {
    expect(contrast('--theme-elevation-0', '--theme-elevation-800')).toBeGreaterThanOrEqual(4.5)
  })

  // The page, and the cards and panels drawn on it.
  const surfaces = ['--theme-elevation-0', '--theme-elevation-50', '--theme-elevation-100']

  it.each(['--theme-elevation-500', '--theme-elevation-800', '--theme-elevation-1000'])(
    'keeps %s text readable on the page and its panels',
    (text) => {
      for (const surface of surfaces) expect(contrast(text, surface), surface).toBeGreaterThanOrEqual(4.5)
    },
  )
})
