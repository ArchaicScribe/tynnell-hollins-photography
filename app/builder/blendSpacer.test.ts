import { describe, it, expect } from 'vitest'
import { blendBackground } from './blendSpacer'

const OLIVE = 'var(--color-btn-bg, #6F6950)'
const GROUND = 'var(--color-ground, #E4E2D8)'

describe('a spacer that blends one section into the next', () => {
  it('stays plain space on a page saved before blending existed, or with only one end chosen', () => {
    expect(blendBackground(undefined, undefined)).toBeUndefined()
    expect(blendBackground('none', OLIVE)).toBeUndefined()
    expect(blendBackground(GROUND, 'none')).toBeUndefined()
  })

  it('is one flat colour when both ends are the same', () => {
    expect(blendBackground(OLIVE, OLIVE)).toBe(OLIVE)
  })

  it('starts as the section above and ends as the section below, easing in between', () => {
    const css = blendBackground(GROUND, OLIVE) as string
    expect(css.startsWith(`linear-gradient(to bottom, ${GROUND} 0%`)).toBe(true)
    expect(css.endsWith(`${OLIVE} 100%)`)).toBe(true)
    // Eased, not a straight line: the first tenth of the way changes the colour far less than a tenth.
    const weights = [...css.matchAll(/color-mix\(in srgb, .+? (\d+)%, .+?\) (\d+)%/g)].map((m) => [Number(m[1]), Number(m[2])])
    expect(weights.length).toBeGreaterThan(4)
    expect(weights[0][0]).toBeLessThan(weights[0][1] / 2)
    // The share of the lower colour only ever grows, so no band shows partway down.
    expect(weights.every((w, i) => i === 0 || w[0] >= weights[i - 1][0])).toBe(true)
  })
})
