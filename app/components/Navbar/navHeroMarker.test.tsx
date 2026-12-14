// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, cleanup, fireEvent } from '@testing-library/react'
import type { ReactElement } from 'react'
import { config } from '@/app/builder/puck.config'
import Hero from '@/app/components/Hero/Hero'
import Navbar from '@/app/components/Navbar/Navbar'
import { markNavHero } from '@/app/lib/navHero'

vi.mock('next/navigation', () => ({ usePathname: () => '/about' }))

// The bar is solid unless the page opens on a full-bleed photo, which that photo announces
// with [data-nav-hero]. Announced with no photo behind it, the bar's words cannot be read.

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Block = { defaultProps: Record<string, any>; render: (props: any) => ReactElement }
const components = config.components as unknown as Record<string, Block>

beforeEach(() => {
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} }))
  vi.stubGlobal('IntersectionObserver', class { observe() {} disconnect() {} unobserve() {} })
  vi.stubGlobal('requestAnimationFrame', (fn: FrameRequestCallback) => { fn(0); return 1 })
})
afterEach(() => vi.unstubAllGlobals())

const announces = (element: ReactElement) => {
  const found = render(element).container.querySelector('[data-nav-hero]') !== null
  cleanup()
  return found
}
const block = (name: string, props: Record<string, unknown>) =>
  components[name].render({ ...components[name].defaultProps, ...props, puck: {} })

describe('an opening photo and the bar', () => {
  it('tells the bar about the home hero only when there is a photo', () => {
    expect(announces(<Hero slides={[{ id: '1', imageUrl: '/a.jpg' }]} />)).toBe(true)
    expect(announces(<Hero slides={[{ id: '1', imageUrl: null }]} />)).toBe(false)
  })

  // A builder block opens the page only when the page flags it (markNavHero, first block only).
  it.each(['Hero', 'FullWidthImage'])('tells the bar about a %s block only when it is first and has a photo', (name) => {
    expect(announces(block(name, { imageUrl: '/a.jpg', navHero: true }))).toBe(true)
    expect.soft(announces(block(name, { imageUrl: '/a.jpg' })), 'not first').toBe(false)
    expect.soft(announces(block(name, { imageUrl: '', navHero: true })), 'no photo').toBe(false)
  })

  it('does not tell the bar about a split Hero, whose photo is only half the width', () => {
    expect(announces(block('Hero', { layout: 'split', imageUrl: '/a.jpg', navHero: true }))).toBe(false)
  })

  it('tells the bar about a canvas only when it opens the page edge to edge on a photo', () => {
    const photo = { type: 'ImageElement', props: { url: '/a.jpg', width: 100, height: 100 } }
    const opening = (props: Record<string, unknown>) => {
      const canvas = { type: 'FreeformSection', props: { id: 'c', canvasHeight: '65vh', spacing: 'none', elements: [photo], ...props } }
      const marked = markNavHero({ root: {}, content: [canvas] }).content[0].props
      return announces(block('FreeformSection', { ...marked, elements: () => null }))
    }

    expect(opening({})).toBe(true)
    expect.soft(opening({ spacing: 'normal' }), 'margins around it').toBe(false)
    expect.soft(opening({ elements: [] }), 'no photo').toBe(false)
    expect.soft(opening({ elements: [{ ...photo, props: { url: '/a.jpg', width: 40, height: 60 } }] }), 'a small photo').toBe(false)
  })

  // The title-over-portrait opening has a pale strip under its photo, inside the same section.
  // A see-through bar over that strip has pale words on a pale ground.
  it('turns solid once the title photo has gone by, while the strip under it is still on screen', () => {
    // The section still reaches well below the bar; the photo behind the title has passed it.
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
      const isTitlePhoto = this.querySelector('img[src="/band.jpg"]') && !this.querySelector('img[src="/front.jpg"]')
      return { bottom: isTitlePhoto ? 40 : 260 } as DOMRect
    })
    const { container } = render(
      <>
        <Navbar />
        {block('Hero', { layout: 'portrait', bandImageUrl: '/band.jpg', imageUrl: '/front.jpg', heading: 'About', navHero: true })}
      </>,
    )

    fireEvent.scroll(window)

    expect(container.querySelector('nav[aria-label="Main navigation"]')?.className).toContain('scrolled')
  })
})
