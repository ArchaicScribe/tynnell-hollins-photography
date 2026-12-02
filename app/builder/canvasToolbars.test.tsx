// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, act, cleanup, waitFor } from '@testing-library/react'

// The buttons that float over a block or element on the builder canvas, driven in a real
// Puck editor.

// Puck measures layout and reads media queries the moment it is imported.
vi.hoisted(() => {
  const g = globalThis as Record<string, unknown>
  g.ResizeObserver = g.IntersectionObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  g.matchMedia = (media: string) => ({ matches: false, media, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} })
  g.CSS = { escape: (s: string) => s.replace(/["\\]/g, '\\$&'), supports: () => false }
  g.DOMMatrixReadOnly = g.DOMMatrix = class { a = 1; b = 0; c = 0; d = 1; e = 0; f = 0 }
  if (typeof document !== 'undefined') {
    document.elementsFromPoint = () => []
    Element.prototype.scrollIntoView = () => {}
    Element.prototype.getAnimations = () => []
  }
})

import { Puck, useGetPuck } from '@measured/puck'
import { BuilderOverlay } from './BuilderOverlay'

// A real editor is slow to start when the whole suite is running. A test that timed out would
// carry on and disturb the next one.
vi.setConfig({ testTimeout: 30_000 })

/* eslint-disable @typescript-eslint/no-explicit-any */
let api: () => any
const Grab = () => {
  api = useGetPuck()
  return <></>
}

const config: any = {
  components: {
    CTA: { fields: { heading: { type: 'text' } }, render: ({ heading }: any) => <p>{heading}</p> },
    FreeformSection: {
      fields: { elements: { type: 'slot' } },
      render: ({ elements: Elements }: any) => (<div className="freeform-canvas"><Elements /></div>),
    },
    TextElement: { fields: { text: { type: 'text' } }, render: ({ text }: any) => <div>{text}</div> },
  },
}

// Ids differ between tests: Puck remembers blocks by id from one editor to the next.
let mounts = 0
async function open(cta: Record<string, unknown> = {}) {
  const n = ++mounts
  const ids = { a: `CTA-a${n}`, b: `CTA-b${n}`, free: `FreeformSection-${n}`, one: `TextElement-1x${n}`, two: `TextElement-2x${n}` }
  const data: any = {
    root: { props: {} },
    content: [
      { type: 'CTA', props: { id: ids.a, heading: 'A', ...cta } },
      { type: 'FreeformSection', props: { id: ids.free, elements: [
        { type: 'TextElement', props: { id: ids.one, text: 'first', x: 1, y: 1, width: 10, height: 10 } },
        { type: 'TextElement', props: { id: ids.two, text: 'second', x: 50, y: 50, width: 10, height: 10 } },
      ] } },
      { type: 'CTA', props: { id: ids.b, heading: 'B' } },
    ],
  }
  render(<Puck config={config} data={data} iframe={{ enabled: false }} overrides={{ headerActions: Grab, componentOverlay: BuilderOverlay, actionBar: () => <></> }} />)
  await waitFor(() => expect(api).toBeDefined())
  await settle()
  return ids
}

// History is recorded a moment after a change.
const settle = () => act(async () => { await new Promise((done) => setTimeout(done, 400)) })
const run = async (change: () => void) => {
  await act(async () => { change() })
  await settle()
}
const select = (id: string) => run(() => api().dispatch({ type: 'setUi', ui: { itemSelector: api().getSelectorForId(id) } }))
const press = async (label: string) => {
  const found = await waitFor(() => {
    const button = [...document.querySelectorAll<HTMLButtonElement>('[data-puck-overlay] button')].find(
      (b) => b.getAttribute('aria-label') === label || b.title === label || b.textContent === label,
    )
    expect(button, `a "${label}" button`).toBeDefined()
    return button!
  }, { timeout: 5000 })
  await run(() => found.click())
}
const blocks = (): any[] => api().appState.data.content
const order = () => blocks().map((b) => b.props.id)

afterEach(cleanup)

describe('section buttons', () => {
  it('bring back a deleted section with one Undo, keeping the edit made before', async () => {
    const ids = await open()
    await select(ids.a)
    await run(() => api().dispatch({ type: 'replace', destinationIndex: 0, destinationZone: 'root:default-zone', data: { type: 'CTA', props: { id: ids.a, heading: 'edited' } } }))
    await select(ids.b)
    await press('Delete')
    expect(order()).toEqual([ids.a, ids.free])

    await run(() => api().history.back())

    expect(order()).toEqual([ids.a, ids.free, ids.b])
    expect(blocks()[0].props.heading).toBe('edited')
  })

  it('give a duplicated freeform section elements of its own', async () => {
    const ids = await open()
    await select(ids.free)
    await press('Duplicate')

    const elementIds = blocks().filter((b) => b.type === 'FreeformSection').flatMap((b) => b.props.elements.map((e: any) => e.props.id))
    expect(elementIds).toHaveLength(4)
    expect(new Set(elementIds).size).toBe(4)
    expect(api().history.hasPast).toBe(true)
  })

  it('keep the moved section selected, so typing still edits it', async () => {
    const ids = await open()
    await select(ids.a)
    await press('Move down')

    expect(order()).toEqual([ids.free, ids.a, ids.b])
    expect(api().selectedItem?.props.id).toBe(ids.a)
  })
})

describe('element buttons', () => {
  const elements = () => blocks()[1].props.elements.map((e: any) => e.props.id)

  it('keep the element selected when it is brought forward', async () => {
    const ids = await open()
    await select(ids.one)
    await press('Bring forward')

    expect(elements()).toEqual([ids.two, ids.one])
    expect(api().selectedItem?.props.id).toBe(ids.one)
  })

  it('do nothing when the top element is brought forward', async () => {
    const ids = await open()
    await select(ids.two)
    const before = api().history.histories.length
    await press('Bring forward')

    expect(elements()).toEqual([ids.one, ids.two])
    expect(api().history.histories.length).toBe(before)
  })
})

describe('Convert to Freeform', () => {
  it('keeps the scroll settings and says what will be lost', async () => {
    const asked = vi.fn<(message?: string) => boolean>(() => true)
    vi.stubGlobal('confirm', asked)
    const ids = await open({ hideUntilFilled: true, scrollOverlap: true, textFadeUp: false, photoMovement: 'strong' })
    await select(ids.a)
    await press('Convert to Freeform')

    expect(asked.mock.calls[0][0]).toContain('Hide until filled in')
    expect(blocks()[0]).toMatchObject({ type: 'FreeformSection', props: { scrollOverlap: true, textFadeUp: false, photoMovement: 'strong' } })
    vi.unstubAllGlobals()
  })
})

describe('element buttons sit on the element', () => {
  it('draw the drag area and handles over the element itself, not the whole canvas', async () => {
    const ids = await open()
    await select(ids.one)

    const box = await waitFor(() => {
      const found = document.querySelector<HTMLElement>('[data-puck-overlay] [data-freeform-box]')
      expect(found).not.toBeNull()
      return found!
    }, { timeout: 5000 })
    expect(box.style.left).toBe('1%')
    expect(box.style.top).toBe('1%')
    expect(box.style.width).toBe('10%')
    expect(box.style.height).toBe('10%')
  })
})

describe('freeform canvas click-through', () => {
  // Puck wraps every element in a box that is stretched over the whole canvas so percent
  // sizes work. That box must not catch the click, or only the top element can be reached.
  it('lets a click go past an element wrapper to the element beneath', async () => {
    const { readFileSync } = await import('node:fs')
    const css = readFileSync('app/builder/puck.config.tsx', 'utf8')

    // Puck's own stylesheet sets `[data-puck-component] { pointer-events: auto !important }`, which a
    // plain rule loses to, so this one has to be important too.
    expect(css).toMatch(/\[data-puck-component\]\{[^}]*pointer-events:none !important/)
    expect(css).toMatch(/\[data-puck-component\] > \*\{[^}]*pointer-events:auto/)
  })
})
