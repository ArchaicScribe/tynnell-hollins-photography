// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, cleanup } from '@testing-library/react'
import { DesignPreviewBridge } from './DesignPreviewBridge'

// The bridge only acts inside the /design editor's preview: loaded with
// ?__designPreview=1 and opened by a window (the popped-out tab case, which is
// the one jsdom can model, since window.top is window itself here).
function sendTheme(vars: Record<string, string>, origin = window.location.origin) {
  window.dispatchEvent(
    new MessageEvent('message', {
      data: { type: 'THP_DESIGN_PREVIEW', vars },
      origin,
    }),
  )
}

const root = () => document.documentElement.style

beforeEach(() => {
  window.history.pushState({}, '', '/?__designPreview=1')
  Object.defineProperty(window, 'opener', { value: { postMessage: vi.fn() }, configurable: true })
})

afterEach(() => {
  cleanup()
  root().cssText = ''
  Object.defineProperty(window, 'opener', { value: null, configurable: true })
  window.history.pushState({}, '', '/')
})

describe('DesignPreviewBridge', () => {
  it('applies the draft theme variables to the page root', () => {
    render(<DesignPreviewBridge />)

    sendTheme({ '--color-bg': '#112233' })

    expect(root().getPropertyValue('--color-bg')).toBe('#112233')
  })

  it('resets a navbar color that only the saved stylesheet defined', () => {
    const style = document.createElement('style')
    style.textContent = ':root { --color-nav-bg: #abcdef; }'
    document.head.appendChild(style)
    render(<DesignPreviewBridge />)

    // The first draft after the editor loads has no navbar color: the user
    // cleared it, or never had one.
    sendTheme({ '--color-bg': '#112233' })

    expect(root().getPropertyValue('--color-nav-bg')).toBe('initial')
    style.remove()
  })

  // Any site can open ours in a window and post messages to it.
  it('ignores messages from another site', () => {
    render(<DesignPreviewBridge />)

    sendTheme({ '--color-bg': '#112233' }, 'https://example.com')

    expect(root().getPropertyValue('--color-bg')).toBe('')
  })

  it('does nothing for a real visitor (no preview flag)', () => {
    window.history.pushState({}, '', '/')
    render(<DesignPreviewBridge />)

    sendTheme({ '--color-bg': '#112233' })

    expect(root().getPropertyValue('--color-bg')).toBe('')
  })
})
