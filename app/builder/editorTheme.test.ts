import { describe, it, expect } from 'vitest'
import { editorThemeCss } from './editorTheme'
import { DEFAULT_THEME } from '@/app/lib/siteTheme'

// The page editor draws the page on a canvas. That canvas has to wear the same colours and fonts
// as the live site, or what Tynnell edits does not look like what visitors get.

describe('editorThemeCss', () => {
  const css = editorThemeCss({ ...DEFAULT_THEME, colorBg: '#E4E2D8', colorHeading: '#6F6950', headingFont: 'cormorant', bodyFont: 'barlow' })

  it('carries the colours chosen in Design', () => {
    expect(css).toContain('--color-bg: #E4E2D8;')
    expect(css).toContain('--color-heading: #6F6950;')
  })

  it('carries the font choices', () => {
    expect(css).toContain('--font-heading:')
    expect(css).toContain('--font-body:')
  })

  it('applies only to the canvas, not to the editor around it', () => {
    expect(css.startsWith('[data-puck-preview]')).toBe(true)
    expect(css).not.toContain(':root')
  })
})
