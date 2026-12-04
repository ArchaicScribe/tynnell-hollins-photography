// @vitest-environment jsdom
import { describe, it, expect, afterEach } from 'vitest'
import { render, cleanup } from '@testing-library/react'
import type { ReactElement } from 'react'
import { config } from './puck.config'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const block = (config.components as any).Statement

const tall = (height: number) => Object.defineProperty(HTMLElement.prototype, 'offsetHeight', { configurable: true, get: () => height })
const pinnedAt = () =>
  render(block.render({ ...block.defaultProps, text: 'Words', scrollOverlap: true, puck: {} }) as ReactElement).container.querySelector('section')!.style.top

afterEach(() => {
  cleanup()
  tall(0)
})

// "Scroll overlap" holds a section still while the next one slides over it.
describe('a pinned section', () => {
  it('can be read to its end before it holds still, when it is taller than the screen', () => {
    tall(window.innerHeight + 300)
    expect(pinnedAt()).toBe('-300px')
    cleanup()

    tall(200)
    expect(pinnedAt()).toBe('0px')
  })
})
