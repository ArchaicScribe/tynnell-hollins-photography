// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, cleanup, act, screen } from '@testing-library/react'
import type { ReactElement } from 'react'
import type { Data } from '@measured/puck'
import { config } from './puck.config'
import { hidePlaceholders } from './hidePlaceholders'

// The Rising Roots window pane, measured on their About page: pinned sections
// fill the screen, and in the "things I love" part a full-screen photo stays put
// with a framed photo on it while short sections scroll over, the framed photo
// changing with each one.

// jsdom has no IntersectionObserver. This fake keeps the callback so a test can
// say "this panel is now in view", the way scrolling would.
let fireIntersection: (target: Element) => void
class FakeIntersectionObserver {
  constructor(cb: IntersectionObserverCallback) {
    fireIntersection = (target) =>
      cb(
        [{ isIntersecting: true, target, boundingClientRect: { top: 0 } } as unknown as IntersectionObserverEntry],
        this as unknown as IntersectionObserver,
      )
  }
  observe() {}
  unobserve() {}
  disconnect() {}
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const components = config.components as any
const draw = (name: string, props: Record<string, unknown>) =>
  render(components[name].render({ ...components[name].defaultProps, ...props, puck: {} }) as ReactElement).container

const rootCss = () => {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const root = (config.root as any).render({ children: null }) as ReactElement
  return [...render(root).container.querySelectorAll('style')].map((s) => s.innerHTML).join('')
}

const panels = [
  { imageUrl: '/dog.jpg', heading: 'My dog', text: 'Editing buddy.' },
  { imageUrl: '/forest.jpg', heading: 'Forest walks', text: 'Where I recharge.' },
  { imageUrl: '', heading: 'Slow mornings', text: 'Coffee first.' },
]
const pane = (props: Record<string, unknown> = {}) =>
  draw('StickyPanels', { layout: 'window', heading: 'Things that make', headingAfter: 'my heart full', backgroundImage: '/hands.jpg', panels, ...props })

beforeEach(() => vi.stubGlobal('IntersectionObserver', FakeIntersectionObserver))
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('Pinned sections fill the screen', () => {
  const blocks: [string, Record<string, unknown>][] = [
    ['Statement', { text: 'Words' }],
    ['SplitImageText', { body: 'Words', imageUrl: '/a.jpg' }],
    ['SplitImageText', { body: 'Words', imageUrl: '/a.jpg', layout: 'overlay' }],
    ['SplitImageText', { body: 'Words', imageUrl: '/a.jpg', layout: 'framed' }],
    ['Hero', { imageUrl: '/a.jpg' }],
  ]

  it.each(blocks)('makes a pinned %s full screen tall', (name, props) => {
    const section = draw(name, { ...props, scrollOverlap: true }).querySelector('section')!

    expect(section.classList.contains('pk-pin')).toBe(true)
  })

  it.each(blocks)('leaves the height of %s alone when it is not pinned', (name, props) => {
    const section = draw(name, props).querySelector('section')!

    expect(section.classList.contains('pk-pin')).toBe(false)
  })

  it('sizes them to the screen, using the phone-safe height where the browser has it', () => {
    const css = rootCss()

    expect(css).toContain('.pk-pin{min-height:100vh !important}')
    expect(css).toContain('@supports (height:100svh){.pk-pin{min-height:100svh !important}}')
  })

  it('centres the words of a plain pinned section in that height', () => {
    const section = draw('Statement', { text: 'Words', scrollOverlap: true }).querySelector('section')!

    expect(section.classList.contains('pk-pin-center')).toBe(true)
    expect(rootCss()).toContain('.pk-pin-center{display:flex;flex-direction:column;justify-content:center}')
  })
})

describe('Split Image + Text, framed photo', () => {
  const story = { layout: 'framed', imageUrl: '/me.jpg', heading: 'It started on the sidelines', body: 'Words', background: 'var(--color-btn-bg, #6F6950)' }

  it('is one of the layouts offered', () => {
    const field = components.SplitImageText.fields.layout.render({ value: 'framed', onChange: () => {} }) as ReactElement
    const options = (field.props as { options: { value: string }[] }).options.map((o) => o.value)

    expect(options).toContain('framed')
  })

  it('shows the photo as an upright frame beside the words', () => {
    const c = draw('SplitImageText', story)
    const frame = c.querySelector<HTMLElement>('[data-photo-frame]')!

    expect(frame.style.aspectRatio).toBe('2 / 3')
    expect(frame.querySelector('img')).toHaveAttribute('src', '/me.jpg')
    expect(screen.getByRole('heading', { name: 'It started on the sidelines' })).toBeInTheDocument()
  })

  it('lays the optional background photo faintly over the colour', () => {
    const faint = draw('SplitImageText', { ...story, backgroundImage: '/hands.jpg' }).querySelector<HTMLImageElement>('img[src="/hands.jpg"]')!

    expect(faint.style.opacity).toBe('0.15')
  })

  it('takes turns with extra photos inside the frame', () => {
    const c = draw('SplitImageText', { ...story, extraPhotos: [{ imageUrl: '/two.jpg' }] })

    expect(c.querySelector('[data-photo-frame] [data-slideshow]')).not.toBeNull()
  })
})

describe('Sticky Panels, full screen window pane', () => {
  const stage = (c: HTMLElement) => c.querySelector<HTMLElement>('[data-pin]')!
  const shownPhoto = (c: HTMLElement) => c.querySelector('[data-pane-photo][data-active] img')

  it('is a choice on the block, with the old two columns still the default', () => {
    expect(components.StickyPanels.fields.layout.options.map((o: { value: string }) => o.value)).toEqual(['columns', 'window'])
    expect(components.StickyPanels.defaultProps.layout).toBe('columns')
  })

  it('pins a full-screen stage with the background photo and the words around the frame', () => {
    const c = pane()

    expect(stage(c).style.position).toBe('sticky')
    expect(stage(c).classList.contains('pk-pin')).toBe(true)
    expect(stage(c).querySelector('img[src="/hands.jpg"]')).not.toBeNull()
    expect(stage(c)).toHaveTextContent('Things that make')
    expect(stage(c)).toHaveTextContent('my heart full')
  })

  it('puts each panel after the stage as its own section, so it scrolls over the stage', () => {
    const c = pane()
    const siblings = [...c.children].filter((el) => el.tagName === 'SECTION')

    expect(siblings).toHaveLength(4)
    expect(siblings[0]).toBe(stage(c))
    expect(siblings.slice(1).map((s) => s.querySelector('h3')?.textContent)).toEqual(['My dog', 'Forest walks', 'Slow mornings'])
  })

  it('changes the framed photo to the panel scrolled into view', () => {
    const c = pane()
    expect(shownPhoto(c)).toHaveAttribute('src', '/dog.jpg')

    act(() => fireIntersection(screen.getByText('Forest walks').closest('section')!))

    expect(shownPhoto(c)).toHaveAttribute('src', '/forest.jpg')
  })

  it('keeps the last photo for a panel that has none', () => {
    const c = pane()

    act(() => fireIntersection(screen.getByText('Slow mornings').closest('section')!))

    expect(shownPhoto(c)).toHaveAttribute('src', '/forest.jpg')
  })

  it('draws nothing when no panel has anything in it', () => {
    expect(pane({ panels: [{ imageUrl: '', heading: '', text: '' }] }).querySelector('section')).toBeNull()
  })

  it('stays visible and says what to do in the editor when every panel is empty', () => {
    const block = components.StickyPanels
    const c = render(block.render({ ...block.defaultProps, layout: 'window', panels: [], puck: { isEditing: true } }) as ReactElement).container

    expect(c).toHaveTextContent('Add a panel')
  })

  it('makes the words above the frame the section heading', () => {
    pane()

    expect(screen.getByRole('heading', { level: 2, name: 'Things that make' })).toBeInTheDocument()
  })

  it('hides every part of it on the devices it is switched off for', () => {
    const c = pane({ hideOnMobile: true })

    expect([...c.querySelectorAll('section')].every((s) => s.classList.contains('pk-hide-mobile'))).toBe(true)
  })

  it('gives a panel with a photo but no words no screen of its own', () => {
    const c = pane({ panels: [...panels, { imageUrl: '/extra.jpg', heading: '', text: '' }] })

    expect(c.querySelectorAll('section')).toHaveLength(4)
    expect(c.querySelector('img[src="/extra.jpg"]')).toBeNull()
  })

  it('stays hidden from visitors while its words are still placeholders, photos or not', () => {
    const page = {
      root: { props: {} },
      content: [{ type: 'StickyPanels', props: { id: 'p', layout: 'window', heading: '[Placeholder] Included', panels: [{ imageUrl: '/a.jpg', heading: '[Placeholder] Before', text: '[Placeholder] Words' }] } }],
    }
    const shown = hidePlaceholders(page as unknown as Data).content[0].props

    expect(draw('StickyPanels', shown).querySelector('section')).toBeNull()
  })

  it('draws no empty frame when no panel has a photo', () => {
    const c = pane({ panels: panels.map((p) => ({ ...p, imageUrl: '' })) })

    expect(stage(c)).not.toBeNull()
    expect(c.querySelector('[data-pane-frame]')).toBeNull()
  })
})

describe('Freeform Section, full screen photo band', () => {
  const Elements = () => <span>photo</span>
  const band = (props: Record<string, unknown>) => draw('FreeformSection', { elements: Elements, ...props })
  const content = (c: HTMLElement) => c.querySelector<HTMLElement>('.freeform-canvas')!.closest('section')!.lastElementChild as HTMLElement

  it('offers a full screen canvas height', () => {
    const options = components.FreeformSection.fields.canvasHeight.options as { label: string; value: string }[]

    expect(options).toContainEqual({ label: 'Full screen', value: '100vh' })
  })

  it('runs a full screen canvas edge to edge, at the phone-safe height', () => {
    const c = band({ canvasHeight: '100vh' })

    expect(content(c).style.padding).toBe('0px')
    expect(c.querySelector('.freeform-canvas')!.classList.contains('pk-canvas-full')).toBe(true)
    expect(rootCss()).toContain('@supports (height:100svh){.pk-canvas-full{height:100svh !important}}')
  })

  it('keeps the usual margins around the other heights', () => {
    const c = band({ canvasHeight: '65vh' })

    expect(content(c).style.padding).not.toBe('0px')
    expect(c.querySelector('.freeform-canvas')!.classList.contains('pk-canvas-full')).toBe(false)
  })
})
