// @vitest-environment jsdom
import { describe, it, expect, afterEach } from 'vitest'
import { render, cleanup } from '@testing-library/react'
import type { ReactElement } from 'react'
import { config } from './puck.config'

// Faults found reviewing the block library: links that did not play, photos that vanished,
// editor instructions shown to visitors, and controls that did nothing.

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const blocks = config.components as Record<string, any>
const draw = (type: string, props: Record<string, unknown> = {}, editing = false) =>
  render(blocks[type].render({ ...blocks[type].defaultProps, ...props, puck: { isEditing: editing } }) as ReactElement).container

afterEach(cleanup)

describe.each(['Video', 'VideoElement'])('video links in the %s block', (type) => {
  const youtube = 'https://www.youtube.com/embed/dQw4w9WgXcQ'

  it.each([
    ['https://youtube.com/shorts/dQw4w9WgXcQ', youtube],
    ['https://www.youtube.com/watch?app=desktop&v=dQw4w9WgXcQ', youtube],
    ['https://www.youtube.com/live/dQw4w9WgXcQ?si=abc', youtube],
    ['https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ', youtube],
    ['https://youtu.be/dQw4w9WgXcQ?si=abc', youtube],
    ['https://player.vimeo.com/video/76979871', 'https://player.vimeo.com/video/76979871'],
    ['https://vimeo.com/channels/staffpicks/76979871', 'https://player.vimeo.com/video/76979871'],
    // An unlisted Vimeo video plays only with its private code.
    ['https://vimeo.com/76979871/8272103f6e', 'https://player.vimeo.com/video/76979871?h=8272103f6e&'],
    ['https://player.vimeo.com/video/76979871?h=8272103f6e', 'https://player.vimeo.com/video/76979871?h=8272103f6e&'],
  ])('plays %s', (videoUrl, player) => {
    const src = draw(type, { videoUrl }).querySelector('iframe')?.getAttribute('src') ?? ''

    expect(src.startsWith(player)).toBe(true)
  })

  it('still plays a video file directly', () => {
    const c = draw(type, { videoUrl: 'https://media.tynnellhollinsphotography.com/clip.mp4' })

    expect(c.querySelector('video')).not.toBeNull()
  })
})

describe('a "Stays fixed" hero', () => {
  it('shows a photo whose file name has spaces and brackets', () => {
    const imageUrl = 'https://media.tynnellhollinsphotography.com/RAW - 8 of 19 (1).jpg'
    const c = draw('Hero', { backgroundBehavior: 'fixed', imageUrl })

    const painted = [...c.querySelectorAll('div')].map((d) => d.style.backgroundImage).find(Boolean)
    expect(painted).toContain('RAW - 8 of 19 (1).jpg')
  })
})

describe('a block with nothing in it', () => {
  const empty = [
    'PhotoGallery', 'PhotoCarousel', 'ImageGrid', 'FreeformPhotoCanvas', 'Video', 'Map', 'InstagramFeed', 'TikTokFeed',
    'ImageElement', 'VideoElement', 'ImageCarouselElement', 'ImageGridElement', 'ImageSlideshowElement', 'MapElement', 'InstagramFeedElement',
  ]
  const nothing = { address: '' }

  it.each(empty)('%s shows visitors nothing', (type) => {
    expect(draw(type, nothing).textContent).toBe('')
    expect(document.querySelector('section')).toBeNull()
  })

  it.each(empty)('%s tells the editor what to add', (type) => {
    expect(draw(type, nothing, true).textContent).toMatch(/Add |Choose /)
  })
})

describe('Freeform Section controls', () => {
  const Elements = () => <p>Words</p>

  it('leaves the words still when "Text fades up" is off', () => {
    const on = draw('FreeformSection', { elements: Elements }).innerHTML
    cleanup()
    const off = draw('FreeformSection', { elements: Elements, textFadeUp: false }).innerHTML

    expect(off).not.toBe(on)
  })

  it('moves the background photo when asked to', () => {
    const c = draw('FreeformSection', { elements: Elements, backgroundImage: '/a.jpg', photoMovement: 'strong' })

    expect(c.querySelector('[data-parallax-layer]')).not.toBeNull()
  })

  it('stacks under the next section when "Scroll overlap" is on', () => {
    const c = draw('FreeformSection', { elements: Elements, scrollOverlap: true })

    expect(c.querySelector('section')?.style.position).toBe('sticky')
  })
})

describe('photo columns on a phone', () => {
  const images = [{ url: '/a.jpg' }, { url: '/b.jpg' }, { url: '/c.jpg' }]

  it.each([
    ['PhotoGallery', { layout: 'masonry', images }, 'pk-cols-flow'],
    ['PhotoGallery', { layout: 'featured', images }, 'pk-cols-grid'],
    ['ImageGrid', { images, columns: '4' }, 'pk-cols-grid'],
    ['ImageGridElement', { images, columns: '4' }, 'pk-cols-grid'],
  ])('%s %o is marked to drop to two columns', (type, props, marker) => {
    expect(draw(type, props).querySelector(`.${marker}`)).not.toBeNull()
  })

  it('has a rule for both markers below the phone width', () => {
    const css = render((config.root!.render as (p: object) => ReactElement)({})).container.querySelector('style')!.textContent!

    expect(css).toMatch(/max-width:640px\)\{\.pk-cols-grid\{grid-template-columns:repeat\(2,/)
    expect(css).toMatch(/\.pk-cols-flow\{column-count:2 !important\}/)
  })
})

describe.each(['SocialLinks', 'SocialLinksElement'])('%s addresses', (type) => {
  const hrefs = (instagramUrl: string) =>
    [...draw(type, { instagramUrl, tiktokUrl: '' }).querySelectorAll('a')].map((a) => a.getAttribute('href'))

  it.each([
    ['instagram.com/someone', 'https://instagram.com/someone'],
    ['  www.instagram.com/someone ', 'https://www.instagram.com/someone'],
    ['https://instagram.com/someone', 'https://instagram.com/someone'],
  ])('sends "%s" to the outside site', (typed, href) => {
    expect(hrefs(typed)).toEqual([href])
  })

  it('leaves out an address that is only spaces', () => {
    expect(hrefs('   ')).toEqual([])
  })
})

describe('blank words', () => {
  it.each([
    ['SectionHeading', { heading: '  ' }, 'h2'],
    ['CTA', { heading: '' }, 'h2'],
    ['ButtonElement', { text: '' }, 'a'],
  ])('%s leaves no empty element for visitors', (type, props, element) => {
    expect(draw(type, props).querySelector(element)).toBeNull()
  })

  it('keeps an empty button selectable in the editor', () => {
    expect(draw('ButtonElement', { text: '' }, true).querySelector('a')).not.toBeNull()
  })
})
