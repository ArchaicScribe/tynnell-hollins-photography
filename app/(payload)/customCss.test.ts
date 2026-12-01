import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'
import path from 'path'

// Payload numbers its colours from the page background (0) to the text end (800 and up). Its
// main buttons are filled with 800 and lettered with 0, and field labels are written in 800.
// The studio theme had set 800 to a dark grey, so the Login button could not be read.
const css = readFileSync(path.resolve(__dirname, 'custom.css'), 'utf8')

function luminance(token: string): number {
  const hex = css.match(new RegExp(`${token}:\\s*#([0-9a-fA-F]{6})\\s*;`))?.[1]
  if (!hex) throw new Error(`${token} is not a six digit hex colour in custom.css`)
  const [r, g, b] = [0, 2, 4].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

const contrast = (a: string, b: string) => {
  const [low, high] = [luminance(a), luminance(b)].sort((x, y) => x - y)
  return (high + 0.05) / (low + 0.05)
}

describe('studio theme', () => {
  it('letters the main buttons readably', () => {
    expect(contrast('--theme-elevation-0', '--theme-elevation-800')).toBeGreaterThanOrEqual(4.5)
  })
})
