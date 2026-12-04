// @vitest-environment jsdom
import { describe, it, expect, afterEach } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import BlogClient from './BlogClient'

// With no posts the page said "No posts in this category yet" above a search button that was
// permanently switched off.

afterEach(cleanup)

describe('the journal list', () => {
  it('says stories are coming when there are none yet, with no filters to press', () => {
    render(<BlogClient posts={[]} categories={[]} />)

    expect(screen.getByText('Stories are on their way.')).toBeTruthy()
    expect(screen.queryAllByRole('button')).toHaveLength(0)
  })

})
