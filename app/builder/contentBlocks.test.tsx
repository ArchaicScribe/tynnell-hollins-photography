// @vitest-environment jsdom
import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import type { ReactElement } from 'react'
import { config } from './puck.config'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const components = config.components as Record<string, any>

type Props = Record<string, unknown>

const draw = (type: string, props: Props, puck: Props = {}) =>
  render(components[type].render({ ...components[type].defaultProps, ...props, puck }) as ReactElement)

const album = { id: 1, slug: 'june', title: 'June', coverUrl: null, coverAlt: '', previewUrls: [], photoCount: 3 }

// Each block decides for itself what is too little to show: [block, half filled, filled].
const blocks: [string, Props, Props][] = [
  ['Statement', { lead: ' ', text: '', closing: '\n' }, { text: 'To love and to hold' }],
  ['Packages', { cards: [{ name: 'Full day', price: '  ' }, { name: '', price: '$4,000' }] }, { cards: [{ name: 'Full day', price: '$4,000' }] }],
  ['Steps', { steps: [{ title: '   ', body: 'orphan' }] }, { steps: [{ title: 'Inquire' }] }],
  ['FeatureColumns', { columns: [{ title: 'Included', lines: '\n \n' }, { title: '', lines: 'Eight hours' }] }, { columns: [{ title: 'Included', lines: 'Eight hours' }] }],
  ['PathChoice', { cards: [{ label: 'Weddings' }, { href: '/portraits' }] }, { cards: [{ label: 'Weddings', href: '/weddings' }] }],
  ['StatsRow', { items: [{ value: '', label: 'Weddings' }] }, { items: [{ value: '150+', label: 'Weddings' }] }],
  ['Accordion', { items: [{ title: 'Question', body: '' }, { title: '', body: 'Answer' }] }, { items: [{ title: 'Question', body: 'Answer' }] }],
  ['SplitImageText', { heading: 'Hello', body: '', buttonText: '' }, { body: 'About me.' }],
  ['CTA', { heading: '  ', subtext: 'A line' }, { heading: 'Book now' }],
  ['AlbumGrid', { resolvedAlbums: [] }, { resolvedAlbums: [album] }],
  ['LiveTestimonials', { resolvedTestimonials: [] }, { resolvedTestimonials: [{ id: 1, clientName: 'Ana', quote: 'Wonderful.' }] }],
  // A free guide sign-up with no guide would take an address and send nothing.
  ['EmailSignup', { kind: 'freebie', heading: 'Free guide', resolvedFreebieReady: false }, { kind: 'freebie', heading: 'Free guide', resolvedFreebieReady: true }],
]

describe('a section she has not finished', () => {
  it.each(blocks)('%s: is hidden from visitors, outlined in the editor, and shown once filled', (type, half, filled) => {
    const visitor = draw(type, { ...half, hideUntilFilled: true })
    expect(visitor.container.innerHTML).toBe('')
    visitor.unmount()

    const editor = draw(type, { ...half, hideUntilFilled: true }, { isEditing: true })
    expect(screen.getByText(/Add your words here:/)).toBeInTheDocument()
    editor.unmount()

    expect(draw(type, { ...filled, hideUntilFilled: true }).container.querySelector('section')).not.toBeNull()
  })

  it('shows a visitor nothing when a block has just been added', () => {
    for (const type of ['Statement', 'PathChoice', 'Packages', 'Steps', 'FeatureColumns']) {
      const { container, unmount } = draw(type, {})
      expect.soft(container.innerHTML, type).toBe('')
      unmount()
    }
  })

  // Pages saved before the "Hide until filled in" switch existed have no value for it.
  it('still shows on a page saved before the switch existed', () => {
    for (const [type, half] of blocks.filter(([type]) => ['SplitImageText', 'CTA', 'AlbumGrid', 'LiveTestimonials', 'Accordion', 'StatsRow', 'EmailSignup'].includes(type))) {
      const { container, unmount } = draw(type, { ...half, hideUntilFilled: undefined })
      expect.soft(container.querySelector('section'), type).not.toBeNull()
      unmount()
    }
  })

  it('draws no empty heading', () => {
    for (const layout of ['bottom', 'centered', 'split', 'portrait']) {
      const { container, unmount } = draw('Hero', { heading: '   ', layout })
      expect.soft(container.querySelector('h1'), `Hero ${layout}`).toBeNull()
      unmount()
    }
    for (const layout of ['split', 'stacked', 'overlay']) {
      const { container, unmount } = draw('SplitImageText', { heading: '  ', body: 'Words', layout, imageUrl: '/a.jpg' })
      expect.soft(container.querySelector('h2'), `SplitImageText ${layout}`).toBeNull()
      unmount()
    }
  })
})

describe('what she types shows on the page', () => {
  it('packages: complete cards with their features, and a button only with words and a link', () => {
    const card = { name: 'Full day', price: 'From $4,000', description: 'Eight hours.', features: 'Engagement session\n\n  Online gallery  ', buttonText: 'Inquire', buttonHref: '#inquire' }
    const { container } = draw('Packages', { cards: [card, { name: 'Half day', price: '' }, { ...card, name: 'Elopement', buttonText: 'Ask', buttonHref: '' }] })

    for (const words of ['Full day', 'Elopement']) expect(screen.getByText(words)).toBeInTheDocument()
    expect(screen.queryByText('Half day')).toBeNull()
    expect([...container.querySelectorAll('li')].slice(0, 2).map((li) => li.textContent)).toEqual(['Engagement session', 'Online gallery'])
    expect(screen.getByRole('link', { name: 'Inquire' })).toHaveAttribute('href', '#inquire')
    expect(screen.queryByRole('link', { name: 'Ask' })).toBeNull()
  })

  it('steps: numbered in order, skipping a step with no title', () => {
    const { container } = draw('Steps', { steps: [{ title: 'Inquire' }, { title: ' ', body: 'orphan' }, { title: 'Book' }] })

    expect([...container.querySelectorAll('li')].map((li) => li.textContent)).toEqual(['01Inquire', '02Book'])
  })

  it('columns: a list under each heading, skipping a heading with nothing under it', () => {
    const { container } = draw('FeatureColumns', { columns: [{ title: 'Before', lines: 'Consultation\n\nTimeline ' }, { title: 'Empty', lines: ' ' }] })

    expect(screen.getByRole('heading', { name: 'Before' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Empty' })).toBeNull()
    expect([...container.querySelectorAll('li')].map((li) => li.textContent)).toEqual(['Consultation', 'Timeline'])
  })

  it('choice cards: each complete card links where she said', () => {
    draw('PathChoice', { cards: [{ label: 'Getting married', href: '/weddings' }, { label: 'No link yet', href: '' }] })

    expect(screen.queryByText('No link yet')).toBeNull()
    expect(screen.getByRole('link', { name: /Getting married/ })).toHaveAttribute('href', '/weddings')
  })

  it('numbers: each filled stat, with the heading and button', () => {
    draw('StatsRow', {
      heading: 'Photographer', buttonText: "Let's chat", buttonHref: '/contact',
      items: [{ value: '150+', label: 'Weddings' }, { value: '', label: 'Years' }],
    })

    expect(screen.getByRole('heading', { name: 'Photographer' })).toBeInTheDocument()
    expect(screen.getByText('150+')).toBeInTheDocument()
    expect(screen.queryByText('Years')).toBeNull()
    expect(screen.getByRole('link', { name: "Let's chat" })).toHaveAttribute('href', '/contact')
  })

  it('a statement: its three lines in order', () => {
    const { container } = draw('Statement', { lead: 'First', text: 'Second', closing: 'Third' })

    expect(container.textContent).toMatch(/First.*Second.*Third/)
  })

  it('a portrait opening: her title and side labels, over the photos she picked', () => {
    const hero = { layout: 'portrait', heading: 'Weddings', imageUrl: '/portrait.jpg', cornerLeft: 'New Mexico', cornerRight: 'Now booking' }
    const photos = (container: HTMLElement) => [...container.querySelectorAll('img')].map((img) => img.getAttribute('src'))

    const own = draw('Hero', { ...hero, bandImageUrl: '/band.jpg' })
    expect(own.container.querySelector('h1')!.textContent).toBe('Weddings')
    expect(photos(own.container)).toEqual(['/band.jpg', '/portrait.jpg'])
    for (const words of ['New Mexico', 'Now booking']) expect(screen.getByText(words)).toBeInTheDocument()
    own.unmount()

    // With no background photo of its own, the portrait doubles as the background.
    expect(photos(draw('Hero', hero).container)).toEqual(['/portrait.jpg', '/portrait.jpg'])
  })

  it('a closing section: the small label she types sits above the heading', () => {
    const { container } = draw('CTA', { eyebrow: 'Your story', heading: 'Book now' })

    expect(container.textContent).toMatch(/Your story.*Book now/)
  })

  it('a brand opening: the business name is the page heading, and a logo is named', () => {
    const words = draw('Hero', { layout: 'brand', imageUrl: '/a.jpg', wordmark: 'Tynnell Hollins', heading: 'Lost in the Moment' })
    expect(words.container.querySelectorAll('h1,h2')).toHaveLength(1)
    expect(words.container.querySelector('h1')!.textContent).toBe('Tynnell Hollins')
    expect(words.container.textContent).toContain('Lost in the Moment')
    words.unmount()

    const logo = draw('Hero', { layout: 'brand', imageUrl: '/a.jpg', wordmark: '', wordmarkImageUrl: '/logo.png', heading: 'The things we keep' })
    expect(logo.container.querySelector('h1 img')).toHaveAttribute('alt', 'Tynnell Hollins Photography')
  })
})
