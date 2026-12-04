// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, act, cleanup } from '@testing-library/react'
import { FadeUp } from './FadeUp'

// Sections start out invisible and fade in on scroll. The risk is a visitor
// left looking at a blank space.

type Entries = { isIntersecting: boolean }[]
let watchers: { cb: (entries: Entries) => void; inset: boolean }[] = []

function stubEnvironment({ reduce = false } = {}) {
  watchers = []
  vi.stubGlobal('matchMedia', () => ({ matches: reduce }))
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      constructor(cb: (entries: Entries) => void, opts?: IntersectionObserverInit) {
        watchers.push({ cb, inset: Boolean(opts?.rootMargin) })
      }
      observe() {}
      disconnect() {}
    },
  )
}

// jsdom has no layout: say where the content sits relative to an 800px screen.
function placeAt(top: number) {
  Object.defineProperty(window, 'innerHeight', { value: 800, configurable: true })
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
    top, height: 200, bottom: top + 200, left: 0, right: 0, width: 0, x: 0, y: top, toJSON() {},
  } as DOMRect)
}

const draw = () => render(<FadeUp enabled><p>Hello</p></FadeUp>)
const wrapper = () => screen.getByText('Hello').parentElement as HTMLElement
const scrollTo = (inset: boolean) => act(() => watchers.find((w) => w.inset === inset)!.cb([{ isIntersecting: true }]))

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  document.documentElement.removeAttribute('data-animations')
})

describe('content that fades up', () => {
  it('waits below the screen, then shows when scrolled to and leaves nothing behind', () => {
    vi.useFakeTimers()
    stubEnvironment()
    placeAt(2000)
    draw()
    expect(wrapper().style.opacity).toBe('0')

    scrollTo(true)
    expect(wrapper().style.opacity).toBe('1')

    // A leftover transform would trap a full-screen photo viewer inside the section.
    act(() => { vi.advanceTimersByTime(1500) })
    expect(wrapper().style.transform).toBe('')
    expect(wrapper().style.opacity).toBe('')
  })

  // A short block at the very bottom of a page can never scroll far enough up.
  it('also shows once the whole block is on screen', () => {
    stubEnvironment()
    placeAt(2000)
    draw()

    scrollTo(false)

    expect(wrapper().style.opacity).toBe('1')
  })

  it('is never hidden when it cannot or should not animate', () => {
    const cases: [string, () => void][] = [
      ['already on screen', () => { stubEnvironment(); placeAt(100) }],
      ['reduced motion', () => { stubEnvironment({ reduce: true }); placeAt(2000) }],
      ['animations switched off in Design', () => { stubEnvironment(); placeAt(2000); document.documentElement.setAttribute('data-animations', 'off') }],
      ['an old browser', () => { stubEnvironment(); placeAt(2000); vi.stubGlobal('IntersectionObserver', undefined) }],
    ]
    for (const [name, arrange] of cases) {
      arrange()
      draw()
      expect.soft(wrapper().style.opacity, name).toBe('')
      cleanup()
      document.documentElement.removeAttribute('data-animations')
    }
  })
})
