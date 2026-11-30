import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'
import path from 'path'
import { DEFAULT_THEME, themeToCssVarMap, type SiteTheme } from './siteTheme'
// Loaded here, not inside the test: the first load is slow enough on a busy machine to use
// up a test's time limit.
import { Photos } from '@/collections/Photos'

// Scroll jank on the About page was measured on 2026-11-19: with the photo muting
// filter (saturate) and the full-screen paper grain layer switched off, slow
// frames dropped to a fraction. Two changes follow. (1) No filter at all when
// photos are at natural colour: `saturate(1)` does nothing visible but still
// makes the browser filter every large photo on every frame. (2) A "Performance
// mode" setting in /design that turns the muting and the grain off together.

const theme = (over: Partial<SiteTheme>): SiteTheme => ({ ...DEFAULT_THEME, ...over })

describe('photo filter', () => {
  it('is not applied at all when photos are at natural colour', () => {
    expect(themeToCssVarMap(theme({ photoTreatment: 'color' }))['--photo-filter']).toBe('none')
  })

  it.each([
    ['muted', 'saturate(0.65)'],
    ['faded', 'saturate(0.3)'],
    ['bw', 'saturate(0)'],
  ] as const)('is %s: %s', (photoTreatment, expected) => {
    expect(themeToCssVarMap(theme({ photoTreatment }))['--photo-filter']).toBe(expected)
  })

  // The thumbnail, card and hero renditions have the colour treatment baked in when
  // a photo is processed (app/lib/photoFinish.ts). Anything else (a full-size
  // original, a legacy file, a static image) is not baked, so it keeps the live
  // filter and still looks muted. Filtering a baked rendition too would mute it twice.
  const globalCss = () => readFileSync(path.resolve(__dirname, '../(site)/globals.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
  const photoRule = () => globalCss().match(/(img:not\(\.no-photo-treatment\)[^{]*)\{([^}]*)\}/)

  it('is the only thing the stylesheet applies to photos, with no filter of its own left over', () => {
    const body = photoRule()?.[2] ?? ''

    expect(body).toContain('filter: var(--photo-filter, none)')
    expect(body).not.toContain('saturate(')
  })

  it('skips the baked renditions, so they are not muted twice', () => {
    const sizes = (Photos.upload as { imageSizes: { name: string; width: number; height: number }[] }).imageSizes
    const selector = photoRule()?.[1] ?? ''

    expect(sizes.length).toBe(3)
    for (const { width, height } of sizes) {
      expect(selector, `${width}x${height} rendition is not excluded`).toContain(`:not([src*="-${width}x${height}."])`)
    }
  })
})

describe('performance mode', () => {
  it('is off by default, so nothing changes until it is switched on', () => {
    expect(DEFAULT_THEME.performanceMode).toBe(false)
  })

  it('leaves muting and grain exactly as chosen while it is off', () => {
    const vars = themeToCssVarMap(theme({ performanceMode: false, photoTreatment: 'muted', paperGrain: 'medium' }))

    expect(vars['--photo-filter']).toBe('saturate(0.65)')
    expect(vars['--paper-grain-opacity']).toBe('0.06')
  })

  // The colour treatment is baked into the renditions now, so Performance mode no
  // longer has anything to do with photos: it removes the one effect still drawn
  // over the whole page on every frame, the paper grain.
  it('turns the paper grain off whatever was chosen, and leaves the photo treatment alone', () => {
    const vars = themeToCssVarMap(theme({ performanceMode: true, photoTreatment: 'muted', paperGrain: 'strong' }))

    expect(vars['--paper-grain-opacity']).toBe('0')
    expect(vars['--photo-filter']).toBe('saturate(0.65)')
  })

  it('keeps the rest of the look: colours and fonts are untouched', () => {
    const on = themeToCssVarMap(theme({ performanceMode: true, colorBg: '#E4E2D8' }))

    expect(on['--color-bg']).toBe('#E4E2D8')
  })
})

// The grain is a full-viewport fixed layer. At opacity 0 the browser skips
// painting it but can still keep the layer, so it is removed outright whenever
// it would be invisible: no grain chosen, or Performance mode.
describe('paper grain layer', () => {
  it('is removed outright when no grain is chosen', () => {
    expect(themeToCssVarMap(theme({ paperGrain: 'none' }))['--paper-grain-display']).toBe('none')
  })

  it('is shown when a grain is chosen', () => {
    expect(themeToCssVarMap(theme({ paperGrain: 'medium' }))['--paper-grain-display']).toBe('block')
  })

  it('is removed outright in Performance mode, whatever grain was chosen', () => {
    expect(themeToCssVarMap(theme({ performanceMode: true, paperGrain: 'strong' }))['--paper-grain-display']).toBe('none')
  })

  it('is driven by that variable in the stylesheet', () => {
    const css = readFileSync(path.resolve(__dirname, '../(site)/globals.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
    const rule = css.match(/body::before\s*\{([^}]*)\}/)?.[1] ?? ''

    expect(rule).toContain('display: var(--paper-grain-display, none)')
  })
})

// The column is added by scripts/migrate-db.mjs, which the Vercel build runs
// before the new code ships. Nothing else fails if the line is dropped: the site
// would quietly fall back to the default theme.
describe('performance_mode column', () => {
  it('is added by the migration script', () => {
    const script = readFileSync(path.resolve(__dirname, '../../scripts/migrate-db.mjs'), 'utf8')

    expect(script).toMatch(/ALTER TABLE "site_design" ADD COLUMN IF NOT EXISTS "performance_mode" boolean DEFAULT false/)
  })
})

// Soft section edges (2026-11-24): a band section (olive or deep olive) used to meet its
// neighbours in a hard line, which the owner flagged as abrupt (the olive About band, the
// near-black closing band and the olive footer). A band now fades into its neighbour over a
// short stretch at its top and bottom; this switch (on by default) turns that off.
describe('soft band edges', () => {
  it('is on by default', () => {
    expect(DEFAULT_THEME.softBandEdges).toBe(true)
  })

  it('writes a fade length when on, and zero when off', () => {
    const on = themeToCssVarMap(theme({ softBandEdges: true }))['--band-edge-size']
    const off = themeToCssVarMap(theme({ softBandEdges: false }))['--band-edge-size']

    expect(on).toMatch(/clamp\(/)
    expect(off).toBe('0px')
  })

  it('has its column added by the migration, on by default', () => {
    const script = readFileSync(path.resolve(__dirname, '../../scripts/migrate-db.mjs'), 'utf8')
    expect(script).toMatch(/ALTER TABLE "site_design" ADD COLUMN IF NOT EXISTS "soft_band_edges" boolean DEFAULT true/)
  })
})
