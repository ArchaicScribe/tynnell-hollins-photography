import { describe, it, expect } from 'vitest'
import { DEFAULT_THEME, OPTIONAL_THEME_VARS, themeToCssVarMap, type SiteTheme } from './siteTheme'
import { SITE_DESIGN_FIELDS } from '@/test/siteDesignFields'

function isRealCssValue(value: unknown): boolean {
  return typeof value === 'string' && value.length > 0 && !value.includes('undefined')
}

describe('themeToCssVarMap', () => {
  // Every select in the /design editor feeds a lookup table here (fonts,
  // grain, shadow, saturation, spacing, radius). An option added to the
  // global without a matching table entry emits `undefined` into the
  // site-wide <style> and silently breaks that property on every page.
  const selects = SITE_DESIGN_FIELDS.filter((f) => f.type === 'select')

  it('emits a real CSS value for every choice in every list', () => {
    for (const field of selects) {
      for (const option of field.options) {
        const map = themeToCssVarMap({ ...DEFAULT_THEME, [field.name]: option } as SiteTheme)

        for (const [cssVar, value] of Object.entries(map)) {
          expect.soft(isRealCssValue(value), `${field.name} = ${option}: ${cssVar} is ${JSON.stringify(value)}`).toBe(true)
        }
      }
    }
  })

  it('wires each color field to its own CSS variable', () => {
    const theme: SiteTheme = {
      ...DEFAULT_THEME,
      colorBg: '#000001',
      colorBgAccent: '#000002',
      colorHeading: '#000003',
      colorBody: '#000004',
      colorDetail: '#000005',
      colorBtnBg: '#000006',
      colorBgCard: '#000007',
      colorBgHover: '#000008',
      colorBgOverlay: '#000009',
      colorBtnText: '#00000a',
      colorBtnHover: '#00000b',
      colorBorder: '#00000c',
      colorBorderSubtle: '#00000d',
      colorBorderSolid: '#00000e',
      tapeMatColor: '#00000f',
      tapeColor: '#000010',
    }

    const map = themeToCssVarMap(theme)

    expect(map).toMatchObject({
      '--color-bg': '#000001',
      '--color-bg-accent': '#000002',
      '--color-heading': '#000003',
      '--color-body': '#000004',
      '--color-detail': '#000005',
      '--color-btn-bg': '#000006',
      '--color-bg-card': '#000007',
      '--color-bg-hover': '#000008',
      '--color-bg-overlay': '#000009',
      '--color-btn-text': '#00000a',
      '--color-btn-hover': '#00000b',
      '--color-border': '#00000c',
      '--color-border-subtle': '#00000d',
      '--color-border-solid': '#00000e',
      '--tape-mat': '#00000f',
      '--tape-color': '#000010',
    })
  })

  // The navbar colours follow the button colours until she picks her own.
  describe('navbar colors', () => {
    it('are written only once saved, trimmed, with a blank counting as not set', () => {
      for (const unset of [DEFAULT_THEME, { ...DEFAULT_THEME, colorNavBg: '   ', colorNavText: ' ' }]) {
        const map = themeToCssVarMap(unset)
        expect.soft(map).not.toHaveProperty('--color-nav-bg')
        expect.soft(map).not.toHaveProperty('--color-nav-text')
      }

      const map = themeToCssVarMap({ ...DEFAULT_THEME, colorNavBg: '  #102030 ', colorNavText: '#f0e0d0' })
      expect(map['--color-nav-bg']).toBe('#102030')
      expect(map['--color-nav-text']).toBe('#f0e0d0')
    })

    // The live preview removes exactly the variables in OPTIONAL_THEME_VARS when a draft drops
    // them, so one left off the list would stick in the preview after being cleared.
    it('are all listed for the preview to clear', () => {
      const all = themeToCssVarMap({ ...DEFAULT_THEME, colorNavBg: '#102030', colorNavText: '#f0e0d0' })
      const optional = Object.keys(all).filter((k) => !(k in themeToCssVarMap(DEFAULT_THEME)))

      expect([...OPTIONAL_THEME_VARS].sort()).toEqual(optional.sort())
    })
  })
})
