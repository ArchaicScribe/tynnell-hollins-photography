// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, act, cleanup } from '@testing-library/react'
import type { ReactElement } from 'react'
import { config } from './puck.config'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const blocks = config.components as Record<string, any>
const block = blocks.ImageElement

const HERO = {
  url: '/hero-background.jpg',
  x: 0, y: 0, width: 100, height: 100,
}

let reducedMotion = false

beforeEach(() => {
  vi.useFakeTimers()
  reducedMotion = false
  window.matchMedia = ((media: string) => ({
    matches: media.includes('prefers-reduced-motion') && reducedMotion,
    media,
    addEventListener() {},
    removeEventListener() {},
    addListener() {},
    removeListener() {},
  })) as unknown as typeof window.matchMedia
})

afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

const imageElement = (props: Record<string, unknown>) =>
  block.render({ ...block.defaultProps, ...HERO, ...props, puck: {} }) as ReactElement

const renderImage = (props: Record<string, unknown>) => render(imageElement(props))

const photos = (container: HTMLElement) => [...container.querySelectorAll('img')]

// The photo a visitor sees is the topmost one that is not transparent.
function shownPhoto(container: HTMLElement) {
  const visible = photos(container).filter((img) => img.style.opacity !== '0')
  expect(visible.length).toBeGreaterThan(0)
  const top = visible.reduce((a, b) => (Number(b.style.zIndex || 0) > Number(a.style.zIndex || 0) ? b : a))
  return top.getAttribute('src')
}

const photo = (container: HTMLElement, src: string) => photos(container).find((img) => img.getAttribute('src') === src)!

const advance = (seconds: number) => act(() => { vi.advanceTimersByTime(seconds * 1000) })

describe('Image element with extra photos', () => {
  // Saved pages are drawn without defaults, so this one has no timing saved.
  it('shows each photo she added in turn and returns to the first, skipping empty slots', () => {
    const seconds = block.fields.rotateSeconds.options[0].value
    const saved = { ...HERO, rotatePhotos: [{ url: '/two.jpg' }, { url: '' }, { url: '/three.jpg' }], puck: {} }
    const { container } = render(block.render(saved) as ReactElement)

    const seen = [shownPhoto(container)]
    for (let turn = 0; turn < 3; turn++) {
      advance(seconds)
      seen.push(shownPhoto(container))
    }

    expect(seen).toEqual(['/hero-background.jpg', '/two.jpg', '/three.jpg', '/hero-background.jpg'])
  })

  it('describes the main photo to screen readers, whichever photo is showing', () => {
    const { container } = renderImage({ rotatePhotos: [{ url: '/two.jpg' }], rotateSeconds: 6, alt: 'Bride walking through a field' })

    advance(6)
    const main = photo(container, '/hero-background.jpg')
    expect(main.getAttribute('alt')).toBe('Bride walking through a field')
    expect(main.getAttribute('aria-hidden')).toBeNull()
    expect(photo(container, '/two.jpg').getAttribute('aria-hidden')).toBe('true')
  })

  it('stays on the main photo for visitors who ask for reduced motion', () => {
    reducedMotion = true
    const { container } = renderImage({ rotatePhotos: [{ url: '/two.jpg' }], rotateSeconds: 6 })

    advance(18)
    expect(shownPhoto(container)).toBe('/hero-background.jpg')
  })
})

// The Image Slideshow element's photos are its content, not a backdrop, so
// stopping it for reduced motion would hide every photo but the first.
describe('Image Slideshow element', () => {
  it('keeps advancing for visitors who ask for reduced motion', () => {
    reducedMotion = true
    const slideshow = blocks.ImageSlideshowElement
    const { container } = render(
      slideshow.render({ ...slideshow.defaultProps, images: [{ url: '/a.jpg' }, { url: '/b.jpg' }], puck: {} }) as ReactElement,
    )

    advance(4)
    expect(shownPhoto(container)).toBe('/b.jpg')
  })
})
