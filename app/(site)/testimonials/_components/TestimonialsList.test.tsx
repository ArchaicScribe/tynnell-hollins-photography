// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'
import TestimonialsList, { type TestimonialItem } from './TestimonialsList'

const review: TestimonialItem = { id: 1, clientName: 'Ana', quote: 'Wonderful.', photoUrl: 'https://media.example/ana.jpg' }

beforeEach(() => vi.stubGlobal('IntersectionObserver', class { observe() {} unobserve() {} disconnect() {} }))
afterEach(() => vi.unstubAllGlobals())

describe('the testimonials list', () => {
  // Where the site starts: one review, whichever layout is chosen.
  it('shows a single review with who said it in every layout, with no lone slider control', () => {
    for (const layout of [false, true, 'slider', 'pinned'] as const) {
      render(<TestimonialsList testimonials={[review]} stickyPhotoScroll={layout} />)
      const article = screen.queryByRole('article', { name: 'Review from Ana' })

      expect.soft(article?.textContent, String(layout)).toContain('Wonderful.')
      expect.soft(article?.textContent, String(layout)).toContain('Ana')
      expect.soft(screen.queryAllByRole('button'), String(layout)).toHaveLength(0)
      cleanup()
    }
  })

  it('leaves no empty frame or caption in the pinned layout when no review has a portrait', () => {
    const list = [1, 2].map((id) => ({ ...review, id, photoUrl: null }))
    render(<TestimonialsList testimonials={list} stickyPhotoScroll="pinned" caption="From kinder people" />)

    expect(screen.queryByRole('img')).toBeNull()
    expect(screen.queryByText('From kinder people')).toBeNull()
    expect(screen.getAllByRole('article')).toHaveLength(2)
  })
})
