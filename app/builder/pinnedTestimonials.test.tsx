// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'
import type { ReactElement } from 'react'
import { config } from './puck.config'

// The Kind words block in its two Rising Roots layouts: 'pinned' and the full-screen window pane.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const block = (config.components as Record<string, any>).LiveTestimonials
const quotes = [
  { id: 1, clientName: 'Ana', quote: 'Wonderful.', photoUrl: 'https://media.example/ana.jpg' },
  { id: 2, clientName: 'Ben', quote: 'So easy.', photoUrl: null },
]
const draw = (props: Record<string, unknown>) =>
  render(block.render({ ...block.defaultProps, resolvedTestimonials: quotes, puck: {}, ...props }) as ReactElement)

beforeEach(() => {
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} }))
  vi.stubGlobal('IntersectionObserver', class { observe() {} disconnect() {} unobserve() {} })
  vi.stubGlobal('requestAnimationFrame', (fn: FrameRequestCallback) => { fn(0); return 1 })
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('the Kind words block', () => {
  it.each(['pinned', 'window'])('uses the label and caption she typed in the %s layout, and drops cleared ones', (layout) => {
    draw({ stickyPhotoScroll: layout, kindWordsLabel: 'Love notes', photoCaption: 'From my couples' })
    expect(screen.getByText('Love notes')).toBeInTheDocument()
    expect(screen.getByText('From my couples')).toBeInTheDocument()
    cleanup()

    draw({ stickyPhotoScroll: layout, kindWordsLabel: '', photoCaption: '' })
    expect(screen.queryByText('Kind words')).toBeNull()
    expect(screen.queryByText('From kinder people')).toBeNull()
  })

  it('shows each quote signed by its client in the window pane', () => {
    const { container } = draw({ stickyPhotoScroll: 'window' })
    const quoted = [...container.querySelectorAll('blockquote')].map((q) => q.closest('section'))

    expect(quoted).toHaveLength(2)
    expect(quoted[0]).toHaveTextContent('Wonderful.')
    expect(quoted[0]?.querySelector('cite')).toHaveTextContent('Ana')
    expect(quoted[1]?.querySelector('cite')).toHaveTextContent('Ben')
  })

  it('pins nothing until there is a testimonial: it says they are coming, or hides when set to', () => {
    expect(draw({ stickyPhotoScroll: 'window', resolvedTestimonials: [] }).container.querySelector('[data-pin]')).toBeNull()
    expect(screen.getByText('Kind words are on their way.')).toBeInTheDocument()
    cleanup()
    expect(draw({ stickyPhotoScroll: 'window', resolvedTestimonials: [], hideUntilFilled: true }).container.innerHTML).toBe('')
  })
})
