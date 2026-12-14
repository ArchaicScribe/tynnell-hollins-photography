// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, cleanup, screen } from '@testing-library/react'
import type { ReactElement } from 'react'
import type { Data } from '@measured/puck'
import { config } from './puck.config'
import { hidePlaceholders } from './hidePlaceholders'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const block = (config.components as any).StickyPanels
const draw = (props: Record<string, unknown>, puck: Record<string, unknown> = {}) =>
  render(block.render({ ...block.defaultProps, layout: 'window', puck, ...props }) as ReactElement).container

beforeEach(() => vi.stubGlobal('IntersectionObserver', class { observe() {} unobserve() {} disconnect() {} }))
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('the Sticky Panels window pane', () => {
  it('gives each panel with words its own section, and nothing to one without', () => {
    const container = draw({
      heading: 'Things I love',
      panels: [
        { imageUrl: '/dog.jpg', heading: 'My dog', text: 'Editing buddy.' },
        { imageUrl: '/extra.jpg', heading: '', text: '' },
      ],
    })

    expect(screen.getByRole('heading', { level: 2, name: 'Things I love' })).toBeInTheDocument()
    expect([...container.querySelectorAll('h3')].map((h) => h.textContent)).toEqual(['My dog'])
    expect(container.querySelector('img[src="/extra.jpg"]')).toBeNull()
  })

  // With motion turned off the framed photo does not stay with the reader, so each
  // section needs its own or only the first photo is ever seen.
  it('keeps each panel\'s own photo with its words', () => {
    const container = draw({
      panels: [
        { imageUrl: '/dog.jpg', heading: 'My dog', text: 'Editing buddy.' },
        { imageUrl: '/sea.jpg', heading: 'Ocean walks', text: 'The tide.' },
        { imageUrl: '', heading: 'Tea', text: 'Always.' },
      ],
    })

    const panels = [...container.querySelectorAll('section')].filter((section) => section.querySelector('h3'))
    expect(panels.map((panel) => panel.querySelector('img')?.getAttribute('src'))).toEqual(['/dog.jpg', '/sea.jpg', undefined])
  })

  it('shows visitors nothing until a panel has words, and tells her what to add', () => {
    const empty = { panels: [{ imageUrl: '/a.jpg', heading: '', text: '' }] }
    expect(draw(empty).querySelector('section')).toBeNull()
    cleanup()

    const page = {
      root: { props: {} },
      content: [{ type: 'StickyPanels', props: { id: 'p', layout: 'window', heading: '[Placeholder] Included', panels: [{ imageUrl: '/a.jpg', heading: '[Placeholder] Before', text: '[Placeholder] Words' }] } }],
    }
    expect(draw(hidePlaceholders(page as unknown as Data).content[0].props).querySelector('section')).toBeNull()
    cleanup()

    expect(draw(empty, { isEditing: true })).toHaveTextContent('Add a panel')
  })
})
