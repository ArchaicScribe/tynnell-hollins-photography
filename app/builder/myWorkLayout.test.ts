import { describe, it, expect } from 'vitest'
import { myWorkWordsFromCurrent } from './myWorkLayout'
import { layoutForSlug } from './pageLayouts'

// The live My work page (page 44): a freeform heading section, then the grid.
const liveMyWork = {
  root: {},
  content: [
    { type: 'FreeformSection', props: { id: 'portfolio-heading', elements: [
      { type: 'TextElement', props: { text: 'Portfolio' } },
      { type: 'TextElement', props: { text: 'Selected Work' } },
    ] } },
    { type: 'PortfolioGrid', props: { id: 'portfolio-grid', category: 'all' } },
  ],
}

describe('rebuilding the My work page', () => {
  it('keeps her eyebrow and heading', () => {
    expect(layoutForSlug('portfolio-builder', liveMyWork)!.content[0].props).toMatchObject({ eyebrow: 'Portfolio', heading: 'Selected Work' })
  })

  it('gives blanks, not a crash, for empty or odd content', () => {
    for (const odd of [undefined, null, {}, { content: 'x' }, { content: [null, 4] }]) {
      expect(myWorkWordsFromCurrent(odd)).toEqual({ heroEyebrow: '', heroHeading: '' })
    }
  })
})
