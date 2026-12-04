import { describe, it, expect } from 'vitest'
import { aboutWordsFromCurrent, BLANK_ABOUT_WORDS } from './aboutLayout'
import { layoutForSlug } from './pageLayouts'

// The shape of the live About page (page 33): freeform sections of text,
// image and button elements, a spacer, and the session-types reveal block.
const el = (type: string, props: Record<string, unknown>) => ({ type, props })
const specialtiesProps = {
  id: 'SpecialtiesReveal-1',
  items: [{ heading: 'Weddings', body: '', photo: '' }, { heading: 'Portraits', body: '', photo: '/p.jpg' }],
  backgroundImage: '/bg.jpg',
}
const liveAbout = {
  root: {},
  content: [
    { type: 'FreeformSection', props: { id: 'about-hero', elements: [
      el('ImageElement', { url: '/selfie-3.jpg' }),
      el('TextElement', { text: 'About' }),
      el('TextElement', { text: 'Tynnell Hollins' }),
      el('TextElement', { text: 'The Woman Behind the Lens' }),
    ] } },
    { type: 'Spacer', props: { id: 'Spacer-1', size: '4rem' } },
    { type: 'FreeformSection', props: { id: 'about-split', elements: [
      el('ImageElement', { url: '/selfie-4.jpg' }),
      el('TextElement', { text: 'My Story' }),
      el('TextElement', { text: 'Where It All Began' }),
      el('TextElement', { text: 'Based in New Mexico.' }),
    ] } },
    { type: 'FreeformSection', props: { elements: [el('TextElement', { text: 'What I Believe' }), el('TextElement', { text: 'I do not just take photographs' })] } },
    { type: 'FreeformSection', props: { elements: [el('TextElement', { text: 'I preserve the in-between moments.' })] } },
    { type: 'FreeformSection', props: { elements: [el('TextElement', { text: 'What I Shoot' }), el('TextElement', { text: 'Capturing Life’s Most Meaningful Moments' })] } },
    { type: 'SpecialtiesReveal', props: specialtiesProps },
    { type: 'FreeformSection', props: { id: 'about-cta', elements: [
      el('TextElement', { text: 'Ready to Create Something Beautiful?' }),
      el('TextElement', { text: 'I would love to hear your story.' }),
      el('ButtonElement', { text: 'Book a Session', href: '/contact' }),
    ] } },
  ],
}

// Rebuilding the About page must not lose what she already wrote.
describe('rebuilding the About page', () => {
  it('keeps her words, photos and session types', () => {
    const page = layoutForSlug('about', liveAbout)!
    const built = JSON.stringify(page)

    for (const kept of Object.values(aboutWordsFromCurrent(liveAbout)).filter((v) => typeof v === 'string' && v)) {
      expect.soft(built, String(kept)).toContain(JSON.stringify(kept).slice(1, -1))
    }
    expect(aboutWordsFromCurrent(liveAbout)).toMatchObject({
      heroImage: '/selfie-3.jpg', heroHeading: 'Tynnell Hollins', storyImage: '/selfie-4.jpg', storyBody: 'Based in New Mexico.',
      beliefBody: 'I preserve the in-between moments.', ctaButtonHref: '/contact',
    })
    expect(page.content.find((b) => b.type === 'SpecialtiesReveal')?.props).toEqual(specialtiesProps)
  })

  it('gives blanks, not a crash, for empty or odd content', () => {
    for (const odd of [undefined, null, {}, { content: 'nope' }, { content: [null, 3, {}] }]) {
      const { specialties, ...words } = aboutWordsFromCurrent(odd)
      expect(specialties).toBeNull()
      expect(words).toEqual(BLANK_ABOUT_WORDS)
    }
  })
})
