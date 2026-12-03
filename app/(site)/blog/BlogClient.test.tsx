// @vitest-environment jsdom
import { describe, it, expect, afterEach } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import BlogClient from './BlogClient'

// With no posts the page said "No posts in this category yet" above a search button that was
// permanently switched off.

afterEach(cleanup)

const post = { id: 1, title: 'First story', slug: 'first-story', publishedAt: null, category: 'weddings', excerpt: null, coverImage: null }

describe('the journal list', () => {
  it('says stories are coming when there are none yet, with no filters to press', () => {
    render(<BlogClient posts={[]} categories={[]} />)

    expect(screen.getByText('Stories are on their way.')).toBeTruthy()
    expect(screen.queryAllByRole('button')).toHaveLength(0)
  })

  it('offers only buttons that do something', () => {
    render(<BlogClient posts={[post]} categories={['weddings']} />)

    expect(screen.getAllByRole('button').map((b) => b.textContent)).toEqual(['All', 'Weddings'])
  })
})
