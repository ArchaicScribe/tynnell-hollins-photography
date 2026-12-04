import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'
import path from 'path'
import { DEFAULT_THEME, themeToCssVarMap } from './siteTheme'
// Loaded here, not inside the test: the first load is slow enough on a busy machine to use
// up a test's time limit.
import { Photos } from '@/collections/Photos'

describe('photo filter', () => {
  // The thumbnail, card and hero renditions have the colour treatment baked in when
  // a photo is processed (app/lib/photoFinish.ts). Anything else (a full-size
  // original, a legacy file, a static image) is not baked, so it keeps the live
  // filter and still looks muted. Filtering a baked rendition too would mute it twice.
  const globalCss = () => readFileSync(path.resolve(__dirname, '../(site)/globals.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
  const photoRule = () => globalCss().match(/(img:not\(\.no-photo-treatment\)[^{]*)\{([^}]*)\}/)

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
  // The grain is a full-screen layer drawn on every frame. The colour treatment is baked into the
  // photos, so this switch leaves it alone.
  it('removes the paper grain whatever was chosen, and leaves the photos alone', () => {
    const vars = themeToCssVarMap({ ...DEFAULT_THEME, performanceMode: true, photoTreatment: 'muted', paperGrain: 'strong' })

    expect(vars['--paper-grain-opacity']).toBe('0')
    expect(vars['--paper-grain-display']).toBe('none')
    expect(vars['--photo-filter']).toBe('saturate(0.65)')
  })
})
