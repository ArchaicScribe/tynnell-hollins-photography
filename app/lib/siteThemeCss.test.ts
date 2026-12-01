import { describe, it, expect } from 'vitest'
import { DEFAULT_THEME, themeToCssVarMap, themeToCssVars } from './siteTheme'

// The result goes into a <style> tag on every public page exactly as written.
describe('the theme written into the page', () => {
  it('keeps every ordinary setting', () => {
    const css = themeToCssVars(DEFAULT_THEME)

    for (const [name, value] of Object.entries(themeToCssVarMap(DEFAULT_THEME))) expect(css).toContain(`${name}: ${value};`)
  })

  // A colour pasted with its semicolon works today and must keep working.
  it('accepts a setting typed with a semicolon on the end', () => {
    expect(themeToCssVars({ ...DEFAULT_THEME, colorBg: '#E4E2D8; ' })).toContain('--color-bg: #E4E2D8;\n')
  })

  it.each([
    ['closes the style tag', '</style><script>alert(1)</script>'],
    ['adds a declaration', 'red; --color-body: red'],
    ['closes the rule', 'red} body { display: none'],
    ['opens a comment', 'red /*'],
  ])('drops a value that %s, and nothing else', (_what, value) => {
    const css = themeToCssVars({ ...DEFAULT_THEME, colorBg: value })

    expect(css).not.toContain(value)
    expect(css).not.toContain('--color-bg:')
    expect(css).toContain(`--color-body: ${DEFAULT_THEME.colorBody};`)
  })
})
