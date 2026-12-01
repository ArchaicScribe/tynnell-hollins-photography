import { describe, it, expect } from 'vitest'
import { isCssColor, isWholeCssValue } from './themeValue'
import { DEFAULT_THEME, themeToCssVars, previewVarMap } from './siteTheme'

// One unclosed bracket in a colour used to swallow every setting written after it.

describe('theme colours', () => {
  it.each([
    '#fff', '#E4E2D8', '#6F695080', 'olive', 'transparent', 'rgb(0, 0, 0)', 'rgba(214, 209, 206, 0.08)',
    'hsl(60 10% 40% / 50%)', 'color-mix(in srgb, var(--x, #000) 50%, transparent)',
  ])('accepts %s', (value) => expect(isCssColor(value)).toBe(true))

  it.each([
    '', '  ', '#ff', '#12345', 'rgba(0, 0, 0, 0.5', 'rgb(0,0,0))', '"red"', "red'", 'red\\', 'red; color: blue', 'url(x) }', '6F6950',
  ])('refuses %j', (value) => expect(isCssColor(value)).toBe(false))

  it('accepts every default colour', () => {
    const colours = Object.entries(DEFAULT_THEME).filter(([key, v]) => /color/i.test(key) && v !== '')
    expect(colours.filter(([, v]) => !isCssColor(v as string))).toEqual([])
  })

  it('leaves a broken value out of the page and keeps the rest', () => {
    const css = themeToCssVars({ ...DEFAULT_THEME, colorBg: 'rgba(0, 0, 0, 0.5', tapeColor: '"' })

    expect(css).not.toContain('--color-bg:')
    expect(css).not.toContain('--tape-color:')
    expect(css).toContain('--color-heading: #D6D1CE;')
    expect(css).toContain("--font-script-role: var(--font-script);")
    expect(isWholeCssValue("'Poppins', sans-serif")).toBe(true)
  })
})

// The preview only sets what it is sent, so a font left out kept showing the previous one.
describe('the design preview', () => {
  it('is told the heading and body fonts even when they are Poppins', () => {
    const vars = previewVarMap({ ...DEFAULT_THEME, headingFont: 'poppins', bodyFont: 'poppins' })

    expect(vars['--font-heading']).toBe("'Poppins', sans-serif")
    expect(vars['--font-body']).toBe("'Poppins', sans-serif")
  })

  it('still shows another chosen font', () => {
    expect(previewVarMap({ ...DEFAULT_THEME, headingFont: 'cormorant' })['--font-heading']).toBe('var(--font-serif)')
  })
})
