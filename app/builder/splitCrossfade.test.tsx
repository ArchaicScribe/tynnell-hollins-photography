// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, act, cleanup } from '@testing-library/react'
import type { ReactElement } from 'react'
import { config } from './puck.config'

// A Split Image + Text photo with extra photos changes by itself with a soft fade,
// as on Rising Roots: on a timer, never tied to scrolling.

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const block = config.components.SplitImageText as any
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const draw = (props: any) => render(block.render({ ...block.defaultProps, imageUrl: '/a.jpg', photoMovement: 'none', body: 'Words', puck: {}, ...props }) as ReactElement).container
const frame = (c: HTMLElement) => c.querySelector<HTMLElement>('[data-slideshow]')
const photos = (c: HTMLElement) => [...(frame(c)?.querySelectorAll('img') ?? [])]
const showing = (c: HTMLElement) => photos(c).filter((i) => i.style.opacity === '1').map((i) => i.getAttribute('src'))
const wait = (ms: number) => act(() => { vi.advanceTimersByTime(ms) })
const extras = { extraPhotos: [{ imageUrl: '/b.jpg' }, { imageUrl: '/c.jpg' }] }

describe('Split Image + Text extra photos', () => {
  afterEach(() => {
    cleanup()
    vi.useRealTimers()
    vi.unstubAllGlobals()
    document.documentElement.removeAttribute('data-animations')
  })

  it('offers an "extra photos" list in the editor, empty by default', () => {
    expect(block.fields.extraPhotos.type).toBe('array')
    expect(block.defaultProps.extraPhotos).toEqual([])
  })

  it('without extra photos renders the one photo exactly as before, with no slideshow', () => {
    const c = draw({})
    expect(frame(c)).toBeNull()
    expect(c.querySelectorAll('img')).toHaveLength(1)
  })

  it('changes photo by itself, with no scrolling, and comes round to the first again', () => {
    vi.useFakeTimers()
    const c = draw(extras)
    expect(photos(c).map((i) => i.getAttribute('src'))).toEqual(['/a.jpg', '/b.jpg', '/c.jpg'])
    expect(showing(c)).toEqual(['/a.jpg'])

    wait(3500)
    wait(800)
    expect(showing(c)).toEqual(['/b.jpg'])

    wait(2700)
    wait(800)
    expect(showing(c)).toEqual(['/c.jpg'])

    wait(2700)
    wait(800)
    expect(showing(c)).toEqual(['/a.jpg'])
  })

  // A longer fade left two faces visibly laid over each other.
  it('fades quickly, so the two photos overlap for only 0.4 seconds', () => {
    vi.useFakeTimers()
    const c = draw(extras)
    expect(photos(c)[1].style.transition).toBe('opacity 0.4s ease')

    wait(3500)
    expect(showing(c)).toEqual(['/a.jpg', '/b.jpg'])
    wait(400)
    expect(showing(c)).toEqual(['/b.jpg'])
  })

  it('holds each photo for the number of seconds chosen in the editor', () => {
    vi.useFakeTimers()
    expect(block.fields.photoSeconds.type).toBe('number')
    const c = draw({ ...extras, photoSeconds: 6 })

    wait(5900)
    expect(showing(c)).toEqual(['/a.jpg'])
    wait(100)
    wait(800)
    expect(showing(c)).toEqual(['/b.jpg'])
  })

  it('stays on the first photo for reduced motion', () => {
    vi.useFakeTimers()
    vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener() {}, removeEventListener() {} }))
    const c = draw(extras)
    wait(12000)
    expect(showing(c)).toEqual(['/a.jpg'])
  })

  it('stays on the first photo when the /design animations switch is off', () => {
    vi.useFakeTimers()
    document.documentElement.setAttribute('data-animations', 'off')
    const c = draw(extras)
    wait(12000)
    expect(showing(c)).toEqual(['/a.jpg'])
  })

  it('keeps the photos underneath the overlay shading and words', () => {
    const c = draw({ ...extras, layout: 'overlay' })
    // The slideshow stacks its photos with z-index, which must not escape its frame.
    expect(frame(c)!.style.isolation).toBe('isolate')
  })

  it('ignores blank extra photo rows', () => {
    const c = draw({ extraPhotos: [{ imageUrl: '' }, { imageUrl: '  ' }, { imageUrl: '/b.jpg' }] })
    expect(photos(c).map((i) => i.getAttribute('src'))).toEqual(['/a.jpg', '/b.jpg'])
  })

  it('keeps changing while the section is pinned by Scroll overlap, since it is not tied to scrolling', () => {
    const c = draw({ scrollOverlap: true, ...extras })
    expect(photos(c)).toHaveLength(3)
  })

  it('says in the editor which layouts the extra photos apply to', () => {
    expect(block.fields.extraPhotos.label).toMatch(/Side by side, Image overlay and Framed photo/)
  })

  it('does nothing without a main photo, because there is nothing to fade from', () => {
    const c = draw({ imageUrl: '', extraPhotos: [{ imageUrl: '/b.jpg' }] })
    expect(frame(c)).toBeNull()
  })
})
