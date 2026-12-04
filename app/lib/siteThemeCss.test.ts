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

  it('drops a value that could break out of its place, and nothing else', () => {
    for (const value of ['</style><script>alert(1)</script>', 'red; --color-body: red', 'red} body { display: none', 'red /*']) {
      const css = themeToCssVars({ ...DEFAULT_THEME, colorBg: value })

      expect.soft(css, value).not.toContain(value)
      expect.soft(css, value).not.toContain('--color-bg:')
      expect.soft(css, value).toContain(`--color-body: ${DEFAULT_THEME.colorBody};`)
    }
  })
})
