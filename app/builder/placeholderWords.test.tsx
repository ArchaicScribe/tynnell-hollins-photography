import { describe, it, expect } from 'vitest'
import type { Data } from '@measured/puck'
import { fillPlaceholders } from './placeholderWords'
import { buildWedding } from './weddingLayout'
import { buildPortraits } from './portraitsLayout'
import { buildMyWork } from './myWorkLayout'
import { buildContact } from './contactLayout'
import { buildHome, BLANK_HOME_WORDS } from './homeLayout'

const pages: [string, Data][] = [
  ['wedding', buildWedding()],
  ['portraits', buildPortraits()],
  ['my work', buildMyWork()],
  ['contact', buildContact()],
  ['home', buildHome(BLANK_HOME_WORDS)],
]

// Every string in a block's props, with its path, for comparing before and after.
function strings(v: unknown, path: string): [string, string][] {
  if (typeof v === 'string') return [[path, v]]
  if (Array.isArray(v)) return v.flatMap((x, i) => strings(x, `${path}[${i}]`))
  if (v && typeof v === 'object') return Object.entries(v).flatMap(([k, x]) => strings(x, `${path}.${k}`))
  return []
}

const words = (data: Data) => data.content.flatMap((b) => strings(b.props, String((b.props as { id: string }).id)))

describe('the dummy words written onto live pages', () => {
  // Visitors are kept from seeing text only if it carries the mark.
  it('are all marked as placeholders, with no invented prices or numbers', () => {
    for (const [page, blank] of pages) {
      const before = new Map(words(blank))
      const added = words(fillPlaceholders(blank)).filter(([path, value]) => value !== before.get(path))

      expect.soft(added.length, page).toBeGreaterThan(0)
      for (const [path, value] of added) {
        // Links, and the names of the pages and session types on choice cards, are real.
        if (/\.(href|buttonHref)$|cards\[\d+\]\.label$/.test(path)) continue
        expect.soft(value, path).toMatch(/^\[Placeholder\]/)
        expect.soft(value, path).not.toMatch(/[$€£\d]/)
      }
    }
  })

  it('never replace words she already has', () => {
    const page = buildContact()
    const top = page.content.find((b) => (b.props as { id: string }).id === 'contact-hero')!
    Object.assign(top.props, { heading: 'Say hello' })

    const hero = fillPlaceholders(page).content.find((b) => (b.props as { id: string }).id === 'contact-hero')!.props

    expect(hero).toMatchObject({ heading: 'Say hello', subheading: expect.stringMatching(/^\[Placeholder\]/) })
  })
})
