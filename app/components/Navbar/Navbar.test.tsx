// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, within } from '@testing-library/react'

let mockPathname = '/'
vi.mock('next/navigation', () => ({
  usePathname: () => mockPathname,
}))

import Navbar from './Navbar'

const hamburger = () => screen.getByRole('button', { name: /navigation menu/i })
const mobileMenu = () => document.getElementById('mobile-menu') as HTMLElement
const mainNav = () => screen.getByRole('navigation', { name: /main navigation/i })
const hrefs = (links: Iterable<Element>) => Array.from(links, (a) => a.getAttribute('href'))
const menuHrefs = () => hrefs(mobileMenu().querySelectorAll('nav li a'))

beforeEach(() => {
  mockPathname = '/'
})

describe('the navigation bar', () => {
  it('takes visitors to the right pages from the bar and from the menu', () => {
    render(<Navbar />)

    const inBar = hrefs(within(mainNav()).getAllByRole('link'))
    for (const page of ['/', '/about', '/wedding-photography', '/portraits', '/portfolio']) {
      expect.soft(inBar, `bar: ${page}`).toContain(page)
    }
    expect(within(mainNav()).getByRole('link', { name: 'Inquire now' })).toHaveAttribute('href', '/contact')
    expect(menuHrefs()).toEqual(['/', '/about', '/wedding-photography', '/portraits', '/portfolio', '/blog', '/contact'])
  })

  it('leaves a page with nothing on it out of the menu', () => {
    render(<Navbar emptyPages={['/blog']} />)

    expect(menuHrefs()).not.toContain('/blog')
    expect(menuHrefs()).toContain('/contact')
  })

  it('lists a builder page in the menu only, and only once if it replaced a fixed page', () => {
    render(<Navbar builderLinks={[{ label: 'About the artist', href: '/about' }, { label: 'Pricing', href: '/pricing' }]} />)

    expect(within(mainNav()).queryByRole('link', { name: 'Pricing' })).toBeNull()
    expect(menuHrefs()).toContain('/pricing')
    expect(menuHrefs().filter((h) => h === '/about')).toHaveLength(1)
  })

  it('puts the "Work with me" cards from Site Settings in the menu', () => {
    render(<Navbar menuCards={[{ title: 'The wedding experience', linkLabel: 'Get the details', href: '/services', imageUrl: '' }]} />)
    fireEvent.click(hamburger())

    expect(mobileMenu()).toContainElement(screen.getByRole('link', { name: /The wedding experience/ }))
  })

  // MobileMenu once called onClose from an effect keyed on the prop, so opening the menu
  // re-rendered, re-fired the effect and closed it again.
  it('keeps the menu open until Escape or a change of page', () => {
    const { rerender } = render(<Navbar />)
    fireEvent.click(hamburger())
    expect(hamburger()).toHaveAttribute('aria-expanded', 'true')
    expect(mobileMenu()).not.toHaveAttribute('aria-hidden')

    fireEvent.keyDown(document, { key: 'Escape' })
    expect(hamburger()).toHaveAttribute('aria-expanded', 'false')

    fireEvent.click(hamburger())
    mockPathname = '/about'
    rerender(<Navbar />)
    expect(hamburger()).toHaveAttribute('aria-expanded', 'false')
    expect(mobileMenu()).toHaveAttribute('aria-hidden', 'true')
  })
})

// The bar is see-through over an opening photo and solid once that photo has gone, so its
// words are never on the pale page. With no opening photo it turns solid after 50px.
describe('the bar turning solid on scroll', () => {
  beforeEach(() => {
    vi.stubGlobal('requestAnimationFrame', (fn: FrameRequestCallback) => { fn(0); return 1 })
    vi.stubGlobal('cancelAnimationFrame', () => {})
  })
  afterEach(() => {
    vi.unstubAllGlobals()
    document.body.innerHTML = ''
    Object.defineProperty(window, 'scrollY', { value: 0, configurable: true })
  })

  const solid = () => mainNav().className.includes('scrolled')
  const scrollTo = (y: number) => {
    Object.defineProperty(window, 'scrollY', { value: y, configurable: true })
    fireEvent.scroll(window)
  }
  const addHero = (edge: { bottom: number }) => {
    const hero = document.createElement('section')
    hero.setAttribute('data-nav-hero', '')
    hero.getBoundingClientRect = () => ({ bottom: edge.bottom }) as DOMRect
    document.body.appendChild(hero)
    return hero
  }

  it('stays see-through while the opening photo is behind it, and not after', () => {
    const edge = { bottom: 600 }
    addHero(edge)
    render(<Navbar />)
    scrollTo(200)
    expect(solid()).toBe(false)

    edge.bottom = -1
    scrollTo(900)
    expect(solid()).toBe(true)

    edge.bottom = 500
    scrollTo(100)
    expect(solid()).toBe(false)
  })

  it('is solid on arrival when the page loads already scrolled past the photo', () => {
    addHero({ bottom: -50 })
    Object.defineProperty(window, 'scrollY', { value: 900, configurable: true })
    render(<Navbar />)

    expect(solid()).toBe(true)
  })

  // A pinned opening photo never scrolls away: the next section slides up over it instead.
  it('turns solid over a pinned opening photo once the next section reaches the bar', () => {
    addHero({ bottom: 700 }).setAttribute('data-pin', '')
    const next = document.createElement('section')
    const edge = { top: 700 }
    next.getBoundingClientRect = () => ({ top: edge.top }) as DOMRect
    document.body.appendChild(next)
    render(<Navbar />)
    scrollTo(200)
    expect(solid()).toBe(false)

    edge.top = 10
    scrollTo(700)

    expect(solid()).toBe(true)
  })

  // The bar is shorter once solid, so judging by its current height made it flicker.
  it('does not flicker when the photo edge sits between the two bar heights', () => {
    addHero({ bottom: 70 })
    render(<Navbar />)
    mainNav().getBoundingClientRect = () => ({ height: solid() ? 58 : 84 }) as DOMRect

    const states = [0, 1, 2, 3].map(() => {
      scrollTo(500)
      return solid()
    })

    expect(new Set(states).size).toBe(1)
  })

  it('turns solid after 50px on a page with no opening photo', () => {
    render(<Navbar />)
    scrollTo(20)
    expect(solid()).toBe(false)

    scrollTo(100)
    expect(solid()).toBe(true)
  })
})
