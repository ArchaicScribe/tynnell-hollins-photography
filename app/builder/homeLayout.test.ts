import { describe, it, expect } from 'vitest'
import { buildHome, homeWordsFromCurrent, BLANK_HOME_WORDS } from './homeLayout'

// The shape of the live Home page (page 43) before this rebuild: freeform
// sections made of text, image and button elements.
const el = (type: string, props: Record<string, unknown>) => ({ type, props })
const liveHome = {
  root: {},
  content: [
    { type: 'FreeformSection', props: { id: 'home-hero', elements: [
      el('ImageElement', { url: '/hero-background.jpg' }),
      el('TextElement', { text: 'Lost in the Moment, Found in Forever', variant: 'heading' }),
      el('TextElement', { text: 'Weddings · Portraits · Families', variant: 'body' }),
      el('ButtonElement', { text: 'Book a Session', href: '/book' }),
    ] } },
    { type: 'FreeformSection', props: { elements: [
      el('TextElement', { text: 'A Few Favorites' }),
      el('TextElement', { text: 'Every frame tells a story' }),
    ] } },
    { type: 'PortfolioGrid', props: { category: 'portraits' } },
    { type: 'FreeformSection', props: { id: 'home-split', elements: [
      el('TextElement', { text: 'About', variant: 'eyebrow' }),
      el('TextElement', { text: "Hey, I'm Tynnell Hollins", variant: 'heading' }),
      el('TextElement', { text: 'Every Moment Deserves to Last Forever\n\nBased in New Mexico.', variant: 'body' }),
      el('ButtonElement', { text: 'My Story', href: '/about' }),
    ] } },
    { type: 'LiveTestimonials', props: {} },
    { type: 'FreeformSection', props: { elements: [
      el('TextElement', { text: 'Your Story Deserves to Be Captured' }),
      el('TextElement', { text: 'Reserve your date with a deposit.' }),
      el('ButtonElement', { text: 'Book a Session', href: '/book' }),
    ] } },
  ],
}

describe('rebuilding the Home page', () => {
  it('puts every word and photo she had into the new hero, about, albums and call to action', () => {
    const blocks = buildHome(homeWordsFromCurrent(liveHome)).content as { type: string; props: Record<string, unknown> }[]
    const first = (type: string) => blocks.find((b) => b.type === type)!.props

    expect(first('Hero')).toMatchObject({
      imageUrl: '/hero-background.jpg', heading: 'Lost in the Moment, Found in Forever',
      subheading: 'Weddings · Portraits · Families', buttonText: 'Book a Session', buttonHref: '/book',
    })
    expect(first('AlbumGrid')).toMatchObject({ heading: 'A Few Favorites', subtext: 'Every frame tells a story' })
    expect(blocks.find((b) => b.props.id === 'home-about')!.props).toMatchObject({
      eyebrow: 'About', heading: "Hey, I'm Tynnell Hollins", body: 'Every Moment Deserves to Last Forever\n\nBased in New Mexico.',
      buttonText: 'My Story', buttonHref: '/about',
    })
    expect(first('CTA')).toMatchObject({
      heading: 'Your Story Deserves to Be Captured', subtext: 'Reserve your date with a deposit.',
      buttonText: 'Book a Session', buttonHref: '/book',
    })
  })

  it.each([
    ['undefined', undefined],
    ['an empty object', {}],
    ['no blocks', { content: [] }],
    ['a block with no props', { content: [{ type: 'Hero', props: {} }] }],
    ['elements that are not arrays', { content: [{ type: 'FreeformSection', props: { elements: 'nope' } }] }],
  ])('returns blanks, never "undefined", for %s', (_name, input) => {
    const words = homeWordsFromCurrent(input)

    expect(words).toEqual(BLANK_HOME_WORDS)
    expect(JSON.stringify(words)).not.toContain('undefined')
  })
})
