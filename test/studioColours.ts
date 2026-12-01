import { readFileSync } from 'fs'
import path from 'path'

// Reads the studio theme so tests can check that text stays readable on it.
const css = readFileSync(path.resolve(__dirname, '../app/(payload)/custom.css'), 'utf8')

type Rgb = [number, number, number]

function hexToRgb(hex: string): Rgb {
  const full = hex.length === 3 ? [...hex].map((c) => c + c).join('') : hex
  return [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16)) as Rgb
}

/** Resolves a theme token, a var() with or without a fallback, a hex colour or an rgb() one. */
export function colour(value: string): Rgb {
  const text = value.trim()
  const token = text.match(/^(?:var\()?(--[\w-]+)/)?.[1]
  if (token) {
    const set = css.match(new RegExp(`${token}:\\s*#([0-9a-fA-F]{6})\\s*;`))?.[1]
    if (!set) throw new Error(`${token} is not a six digit hex colour in custom.css`)
    return hexToRgb(set)
  }
  const hex = text.match(/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/)?.[1]
  if (hex) return hexToRgb(hex)
  const rgb = text.match(/^rgb\((\d+), (\d+), (\d+)\)$/)
  if (rgb) return [Number(rgb[1]), Number(rgb[2]), Number(rgb[3])]
  throw new Error(`Cannot read the colour "${value}"`)
}

function luminance(rgb: Rgb): number {
  const [r, g, b] = rgb.map((v) => {
    const c = v / 255
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

/** Contrast ratio between two colours, from 1 (identical) to 21. Text needs 4.5. */
export function contrast(a: string, b: string): number {
  const [low, high] = [luminance(colour(a)), luminance(colour(b))].sort((x, y) => x - y)
  return (high + 0.05) / (low + 0.05)
}
