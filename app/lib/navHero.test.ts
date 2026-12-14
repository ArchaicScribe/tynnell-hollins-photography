import { describe, it, expect } from 'vitest'
import type { Data } from '@measured/puck'
import { markNavHero } from './navHero'

// The bar is see-through only when a builder page OPENS on a full-bleed photo. A photo
// further down, or one hidden on some screens, must not make it see-through.

const doc = (...content: { type: string; props: Record<string, unknown> }[]): Data =>
  ({ content: content.map((c, i) => ({ type: c.type, props: { id: `b${i}`, ...c.props } })), root: {} }) as Data

const flagged = (d: Data) => markNavHero(d).content.map((c) => (c.props as { navHero?: boolean }).navHero === true)

const photo = { imageUrl: '/a.jpg' }

describe('markNavHero', () => {
  it.each(['Hero', 'FullWidthImage'])('flags a first %s block that has a photo', (type) => {
    expect(flagged(doc({ type, props: photo }))).toEqual([true])
  })

  it('flags a portrait opening that has only the photo behind it', () => {
    expect(flagged(doc({ type: 'Hero', props: { layout: 'portrait', imageUrl: '', bandImageUrl: '/b.jpg' } }))).toEqual([true])
  })

  it('flags nothing otherwise', () => {
    const cases: [string, Data][] = [
      ['not first', doc({ type: 'SectionHeading', props: {} }, { type: 'FullWidthImage', props: photo })],
      ['not a hero', doc({ type: 'SectionHeading', props: photo })],
      ['no photo', doc({ type: 'Hero', props: { imageUrl: '' } })],
      ['split layout', doc({ type: 'Hero', props: { ...photo, layout: 'split' } })],
      ['hidden on a phone', doc({ type: 'Hero', props: { ...photo, hideOnMobile: true } })],
      ['hidden on a wide screen', doc({ type: 'FullWidthImage', props: { ...photo, hideOnDesktop: true } })],
      ['an empty page', doc()],
    ]
    for (const [name, data] of cases) expect.soft(flagged(data), name).not.toContain(true)
  })
})
