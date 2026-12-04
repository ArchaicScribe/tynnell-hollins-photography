// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen } from '@testing-library/react'

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }))

const { BlogPostSidebar } = await import('./BlogPostSidebar')

afterEach(() => vi.unstubAllGlobals())

describe('the list of blog posts', () => {
  // An empty list invites her to start again, as though her posts were gone.
  it('says it could not be loaded instead of showing no posts', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 500 })))

    render(<BlogPostSidebar selectedSlug={null} />)

    expect(await screen.findByRole('alert')).toHaveTextContent(/couldn't load posts/i)
    expect(screen.queryByText(/write your first one/i)).toBeNull()
  })
})
