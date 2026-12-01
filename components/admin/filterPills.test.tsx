// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'

vi.mock('next/link', () => ({ default: ({ children, href }: { children: React.ReactNode; href: string }) => <a href={href}>{children}</a> }))

import { PhotoGridView } from './PhotoGridView'
import { TestimonialsGridView } from './TestimonialsGridView'
import { contrast } from '../../test/studioColours'

beforeEach(() => {
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, status: 200, json: async () => ({ docs: [], totalDocs: 0, totalPages: 1 }) })))
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

// The chosen filter is filled with one of the theme's text colours, so its own lettering has
// to contrast with that fill, whatever the theme sets it to.
describe('the chosen filter', () => {
  it.each([
    ['photo library', PhotoGridView],
    ['testimonials', TestimonialsGridView],
  ] as const)('is readable in the %s', (_screen, View) => {
    render(<View />)
    const chosen = screen.getAllByRole('button', { pressed: true })[0]

    expect(contrast(chosen.style.color, chosen.style.background)).toBeGreaterThanOrEqual(4.5)
  })
})
