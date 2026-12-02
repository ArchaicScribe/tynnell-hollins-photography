// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, fireEvent, cleanup } from '@testing-library/react'
import { FreeformPhotoCanvasField, type FreeformPhoto } from './FreeformPhotoCanvasField'

// Dragging and resizing a placed photo has to work with a finger or a pen, not only a mouse.

afterEach(() => { cleanup(); vi.restoreAllMocks() })

const photo: FreeformPhoto = { id: 'p1', url: '/a.jpg', x: 10, y: 10, width: 20, height: 20, rotate: 0 }

function setup() {
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue({ width: 1000, height: 500, left: 0, top: 0, right: 1000, bottom: 500, x: 0, y: 0, toJSON() {} })
  const onChange = vi.fn()
  const { container } = render(<FreeformPhotoCanvasField value={[photo]} onChange={onChange} />)
  const tile = container.querySelector<HTMLElement>('div[style*="cursor: move"]')!
  const handle = container.querySelector<HTMLElement>('[title="Drag to resize"]')!
  return { onChange, tile, handle }
}

const touch = (clientX: number, clientY: number, pointerId = 7) => ({ clientX, clientY, pointerId, pointerType: 'touch', button: 0, isPrimary: true })

describe('placing a photo on the freeform canvas', () => {
  it('moves with a finger', () => {
    const { onChange, tile } = setup()
    fireEvent.pointerDown(tile, touch(100, 100))
    fireEvent.pointerMove(document, touch(200, 150))
    fireEvent.pointerUp(document, touch(200, 150))

    // 100px of 1000 is 10%, 50px of 500 is 10%.
    expect(onChange).toHaveBeenLastCalledWith([expect.objectContaining({ x: 20, y: 20 })])
  })

  it('resizes with a finger', () => {
    const { onChange, handle } = setup()
    fireEvent.pointerDown(handle, touch(300, 150))
    fireEvent.pointerMove(document, touch(400, 200))

    expect(onChange).toHaveBeenLastCalledWith([expect.objectContaining({ width: 30, height: 30 })])
  })

  it('stops following the finger once it is lifted', () => {
    const { onChange, tile } = setup()
    fireEvent.pointerDown(tile, touch(100, 100))
    fireEvent.pointerUp(document, touch(100, 100))
    onChange.mockClear()
    fireEvent.pointerMove(document, touch(500, 500))

    expect(onChange).not.toHaveBeenCalled()
  })

  it('stops when the browser takes the touch over, for instance to scroll', () => {
    const { onChange, tile } = setup()
    fireEvent.pointerDown(tile, touch(100, 100))
    fireEvent.pointerCancel(document, touch(100, 100))
    onChange.mockClear()
    fireEvent.pointerMove(document, touch(500, 500))

    expect(onChange).not.toHaveBeenCalled()
  })

  it('ignores a second finger', () => {
    const { onChange, tile } = setup()
    fireEvent.pointerDown(tile, touch(100, 100, 7))
    onChange.mockClear()
    fireEvent.pointerMove(document, touch(900, 400, 8))

    expect(onChange).not.toHaveBeenCalled()
  })

  it('does not start a drag from the remove button', () => {
    const { onChange } = setup()
    const remove = document.querySelector<HTMLElement>('[aria-label="Remove photo"]')!
    fireEvent.pointerDown(remove, touch(0, 0))
    fireEvent.pointerMove(document, touch(300, 300))

    expect(onChange).not.toHaveBeenCalled()
  })

  it('still works with a mouse', () => {
    const { onChange, tile } = setup()
    fireEvent.pointerDown(tile, { clientX: 100, clientY: 100, pointerId: 1, pointerType: 'mouse', button: 0 })
    fireEvent.pointerMove(document, { clientX: 200, clientY: 100, pointerId: 1, pointerType: 'mouse' })

    expect(onChange).toHaveBeenLastCalledWith([expect.objectContaining({ x: 20, y: 10 })])
  })
})
