// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, act, cleanup } from '@testing-library/react'
import type { ReactElement } from 'react'
import { config } from './puck.config'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const block = config.components.SplitImageText as any

afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

describe('extra photos on Split Image + Text', () => {
  it('shows each photo she added in turn, skipping blank rows, and starts again', () => {
    vi.useFakeTimers()
    const props = { imageUrl: '/a.jpg', body: 'Words', photoMovement: 'none', extraPhotos: [{ imageUrl: '/b.jpg' }, { imageUrl: '  ' }, { imageUrl: '/c.jpg' }] }
    const { container } = render(block.render({ ...block.defaultProps, ...props, puck: {} }) as ReactElement)
    const showing = () => [...container.querySelectorAll<HTMLImageElement>('[data-slideshow] img')].filter((i) => i.style.opacity === '1').map((i) => i.getAttribute('src'))

    const seen = [showing()]
    for (let second = 0; second < 15; second++) {
      act(() => { vi.advanceTimersByTime(1000) })
      if (showing().length === 1 && showing()[0] !== seen.at(-1)![0]) seen.push(showing())
    }

    expect(seen.slice(0, 4).flat()).toEqual(['/a.jpg', '/b.jpg', '/c.jpg', '/a.jpg'])
  })
})
