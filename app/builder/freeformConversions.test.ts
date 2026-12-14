import { describe, it, expect } from 'vitest'
import { FREEFORM_CONVERSIONS, conversionLosses } from './freeformConversions'

// Converting a section to a freeform one replaces it, so nothing she typed or picked may
// disappear without being named in the question she is asked first.

describe('converting a section to a freeform section', () => {
  it('keeps the small label she typed above a closing heading', () => {
    const seeds = FREEFORM_CONVERSIONS.CTA({ eyebrow: 'Your story', heading: 'Get in touch' })
    expect(seeds.map((seed) => seed.props.text)).toContain('Your story')
  })

  it('warns that the photo behind a portrait opening is left out', () => {
    expect(conversionLosses('Hero', { layout: 'portrait', bandImageUrl: '/b.jpg' })).toContain('the photo behind the portrait')
  })
})
