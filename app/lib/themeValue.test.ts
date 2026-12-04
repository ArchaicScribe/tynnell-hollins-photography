import { describe, it, expect } from 'vitest'
import { isCssColor } from './themeValue'
import { DEFAULT_THEME, themeToCssVars, previewVarMap } from './siteTheme'

describe('theme colours', () => {
  it('are accepted in the ways she might write one, and refused when broken', () => {
    for (const value of ['#fff', '#6F695080', 'olive', 'rgba(214, 209, 206, 0.08)', 'hsl(60 10% 40% / 50%)', 'color-mix(in srgb, var(--x, #000) 50%, transparent)']) {
      expect.soft(isCssColor(value), value).toBe(true)
    }
    for (const value of ['', '#12345', 'rgba(0, 0, 0, 0.5', 'rgb(0,0,0))', "red'", 'red; color: blue', '6F6950']) {
      expect.soft(isCssColor(value), value).toBe(false)
    }
  })

  // A default that failed the check would block saving a design that never touched it.
  it('include every default colour', () => {
    const colours = Object.entries(DEFAULT_THEME).filter(([key, v]) => /color/i.test(key) && v !== '')

    expect(colours.filter(([, v]) => !isCssColor(v as string))).toEqual([])
  })

  // One unclosed bracket used to swallow every setting written after it.
  it('cannot swallow the settings after them when broken', () => {
    const css = themeToCssVars({ ...DEFAULT_THEME, colorBg: 'rgba(0, 0, 0, 0.5', tapeColor: '"' })

    expect(css).not.toContain('--color-bg:')
    expect(css).not.toContain('--tape-color:')
    expect(css).toContain('--color-heading: #D6D1CE;')
    expect(css).toContain('--font-script-role: var(--font-script);')
  })
})

// The preview only sets what it is sent, so a font left out kept showing the previous one.
describe('the design preview', () => {
  it('is told the heading and body fonts even when they are Poppins', () => {
    const vars = previewVarMap({ ...DEFAULT_THEME, headingFont: 'poppins', bodyFont: 'poppins' })

    expect(vars['--font-heading']).toBe("'Poppins', sans-serif")
    expect(vars['--font-body']).toBe("'Poppins', sans-serif")
  })
})
