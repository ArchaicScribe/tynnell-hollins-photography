// @vitest-environment jsdom
import { describe, it, expect, afterEach } from 'vitest'
import { render, cleanup } from '@testing-library/react'
import type { ReactElement } from 'react'
import { config } from './puck.config'

// "Scroll overlap" is the Rising Roots window pane: the section stays pinned and
// the sections after it slide up over it.

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const components = config.components as any
const draw = (name: string, props: Record<string, unknown>) =>
  render(components[name].render({ ...components[name].defaultProps, ...props, puck: {} }) as ReactElement).container.querySelector('section')!

const blocks: [string, Record<string, unknown>][] = [
  ['Statement', { text: 'Words' }],
  ['SplitImageText', { body: 'Words', imageUrl: '/a.jpg' }],
  ['SplitImageText', { body: 'Words', imageUrl: '/a.jpg', layout: 'overlay' }],
  ['Hero', { imageUrl: '/a.jpg', height: '100vh' }],
]

const tall = (height: number) => Object.defineProperty(HTMLElement.prototype, 'offsetHeight', { configurable: true, get: () => height })

afterEach(() => {
  cleanup()
  tall(0)
  document.documentElement.removeAttribute('data-animations')
})

describe('Scroll overlap', () => {
  it.each(blocks)('pins %s without raising it above what follows', (name, props) => {
    const section = draw(name, { ...props, scrollOverlap: true })

    expect(section.hasAttribute('data-pin')).toBe(true)
    expect(section.style.position).toBe('sticky')
    expect(section.style.zIndex).toBe('')
  })

  it.each(blocks)('leaves %s alone when it is off', (name, props) => {
    const section = draw(name, props)

    expect(section.hasAttribute('data-pin')).toBe(false)
    expect(section.style.position).not.toBe('sticky')
  })

  // Without this the pinned words showed through the section sliding over them.
  it('layers everything after a pinned section over it, on a solid ground', () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const root = (config.root as any).render({ children: null }) as ReactElement
    const css = [...render(root).container.querySelectorAll('style')].map((s) => s.innerHTML).join('')

    expect(css).toContain(':where([data-pin]~*){position:relative;background-color:var(--color-bg)}')
  })

  it('offers the switch on the Hero, off to begin with', () => {
    expect(components.Hero.fields.scrollOverlap).toBeDefined()
    expect(components.Hero.defaultProps.scrollOverlap).toBe(false)
  })

  it('lets a section taller than the screen be read to its end before it pins', () => {
    tall(window.innerHeight + 300)

    expect(draw('Statement', { text: 'Words', scrollOverlap: true }).style.top).toBe('-300px')
  })

  it('pins a section that fits the screen at the top', () => {
    tall(200)

    expect(draw('Statement', { text: 'Words', scrollOverlap: true }).style.top).toBe('0px')
  })

  it('does not pin when the /design animations switch is off', () => {
    document.documentElement.setAttribute('data-animations', 'off')

    expect(draw('Statement', { text: 'Words', scrollOverlap: true }).style.position).toBe('relative')
  })
})

// Rising Roots pins several sections on desktop that scroll plainly on a phone.
describe('Scroll overlap, desktop only', () => {
  const css = () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const root = (config.root as any).render({ children: null }) as ReactElement
    return [...render(root).container.querySelectorAll('style')].map((s) => s.innerHTML).join('')
  }

  it('is a choice beside On and Off', () => {
    expect(components.Statement.fields.scrollOverlap.options.map((o: { value: unknown }) => o.value)).toEqual([false, true, 'desktop'])
  })

  it.each(blocks)('pins %s, marked as a desktop pin', (name, props) => {
    const section = draw(name, { ...props, scrollOverlap: 'desktop' })

    expect(section.style.position).toBe('sticky')
    expect(section.classList.contains('pk-pin-desktop')).toBe(true)
    expect(section.classList.contains('pk-pin')).toBe(false)
  })

  it('lets go of it on a phone and only makes it full screen on a wider one', () => {
    expect(css()).toContain('@media (max-width:640px){.pk-pin-desktop{position:relative !important;top:auto !important}}')
    expect(css()).toContain('@media (min-width:641px){.pk-pin-desktop{min-height:100vh !important}')
  })
})
