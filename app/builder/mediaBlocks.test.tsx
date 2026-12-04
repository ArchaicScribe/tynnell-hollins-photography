// @vitest-environment jsdom
import { describe, it, expect, afterEach } from 'vitest'
import { render, cleanup } from '@testing-library/react'
import type { ReactElement } from 'react'
import { config } from './puck.config'

// What a visitor gets from the media blocks: the video plays, the link goes where it says,
// and an unfinished block never shows them the editor's instructions.

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const blocks = config.components as Record<string, any>
const draw = (type: string, props: Record<string, unknown> = {}, editing = false) =>
  render(blocks[type].render({ ...blocks[type].defaultProps, ...props, puck: { isEditing: editing } }) as ReactElement).container

afterEach(cleanup)

// Both video blocks read a pasted link the same way, so the link shapes are tried once.
describe('a video link she pastes', () => {
  const youtube = 'https://www.youtube.com/embed/dQw4w9WgXcQ'
  const player = (type: string, videoUrl: string) => draw(type, { videoUrl }).querySelector('iframe')?.getAttribute('src') ?? ''

  it.each([
    ['https://youtube.com/shorts/dQw4w9WgXcQ', youtube],
    ['https://www.youtube.com/watch?app=desktop&v=dQw4w9WgXcQ', youtube],
    ['https://www.youtube.com/live/dQw4w9WgXcQ?si=abc', youtube],
    ['https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ', youtube],
    ['https://youtu.be/dQw4w9WgXcQ?si=abc', youtube],
    ['https://vimeo.com/channels/staffpicks/76979871', 'https://player.vimeo.com/video/76979871'],
    // An unlisted Vimeo video plays only with its private code.
    ['https://vimeo.com/76979871/8272103f6e', 'https://player.vimeo.com/video/76979871?h=8272103f6e&'],
    ['https://player.vimeo.com/video/76979871?h=8272103f6e', 'https://player.vimeo.com/video/76979871?h=8272103f6e&'],
  ])('plays %s', (videoUrl, expected) => {
    expect(player('Video', videoUrl).startsWith(expected)).toBe(true)
  })

  it('plays on the free-form canvas too', () => {
    expect(player('VideoElement', 'https://youtu.be/dQw4w9WgXcQ').startsWith(youtube)).toBe(true)
  })

  it.each(['Video', 'VideoElement'])('plays a video file directly in the %s block', (type) => {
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

  it.each(empty)('%s shows visitors nothing and tells the editor what to add', (type) => {
    expect(draw(type, nothing).textContent).toBe('')
    expect(document.querySelector('section')).toBeNull()
    cleanup()

    expect(draw(type, nothing, true).textContent).toMatch(/Add |Choose /)
  })
})

// Both social blocks build their links with one function, so the typed variants are tried once.
describe('a social address she types', () => {
  const hrefs = (type: string, instagramUrl: string) =>
    [...draw(type, { instagramUrl, tiktokUrl: '' }).querySelectorAll('a')].map((a) => a.getAttribute('href'))

  it.each([
    ['  www.instagram.com/someone ', 'https://www.instagram.com/someone'],
    ['https://instagram.com/someone', 'https://instagram.com/someone'],
  ])('sends "%s" to the outside site', (typed, href) => {
    expect(hrefs('SocialLinks', typed)).toEqual([href])
  })

  it('leaves out an address that is only spaces', () => {
    expect(hrefs('SocialLinks', '   ')).toEqual([])
  })

  it('sends visitors to the outside site from the free-form canvas too', () => {
    expect(hrefs('SocialLinksElement', 'instagram.com/someone')).toEqual(['https://instagram.com/someone'])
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
