// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'
import StickyPanels from './StickyPanels'

beforeEach(() => vi.stubGlobal('IntersectionObserver', class { observe() {} unobserve() {} disconnect() {} }))
afterEach(() => vi.unstubAllGlobals())

const empty = { imageUrl: '', heading: '', text: '' }

describe('StickyPanels', () => {
  it('leaves out panels with nothing in them, and the whole section when none has anything', () => {
    render(<StickyPanels panels={[{ imageUrl: '', heading: 'My dog', text: 'My favorite editing buddy.' }, empty]} />)
    expect(screen.getAllByRole('article')).toHaveLength(1)
    cleanup()

    expect(render(<StickyPanels panels={[empty]} />).container).toBeEmptyDOMElement()
  })
})
