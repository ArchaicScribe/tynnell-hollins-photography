// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, fireEvent, cleanup } from '@testing-library/react'

// Dragging and resizing an element on the builder canvas has to work with a finger or a pen too.

const dispatch = vi.fn()
const item = { type: 'TextElement', props: { id: 'T1', x: 10, y: 10, width: 20, height: 20 } }
vi.mock('@measured/puck', () => ({
  useGetPuck: () => () => ({
    dispatch,
    config: { components: { TextElement: { label: 'Text' } } },
    getItemById: () => item,
    getSelectorForId: () => ({ index: 0, zone: 'slot' }),
  }),
}))
vi.mock('./reorderKeepingSelection', () => ({ reorderKeepingSelection: vi.fn() }))

const { FreeformElementToolbar } = await import('./FreeformElementToolbar')

afterEach(() => { cleanup(); dispatch.mockReset() })

const touch = (clientX: number, clientY: number, pointerId = 3) => ({ clientX, clientY, pointerId, pointerType: 'touch', button: 0, isPrimary: true })

function setup() {
  // The canvas is the parent of the drop zone that holds the element's wrapper.
  document.body.innerHTML = '<div id="canvas"><div data-puck-dropzone><div data-puck-component="T1"></div></div></div>'
  document.getElementById('canvas')!.getBoundingClientRect = () => ({ width: 1000, height: 500, left: 0, top: 0, right: 1000, bottom: 500, x: 0, y: 0, toJSON() {} })
  const { container } = render(
    <FreeformElementToolbar componentId="T1" componentType="TextElement" hover isSelected={false}>
      <span />
    </FreeformElementToolbar>,
  )
  const area = container.querySelector<HTMLElement>('[style*="cursor: move"]')!
  const handle = container.querySelector<HTMLElement>('[title="Drag to resize"]')!
  return { area, handle }
}

const lastProps = () => dispatch.mock.calls.at(-1)![0].data.props

describe('moving an element on the canvas with a finger', () => {
  it('moves and resizes it', () => {
    const { area, handle } = setup()
    fireEvent.pointerDown(area, touch(100, 100))
    fireEvent.pointerMove(document, touch(200, 150))
    expect(lastProps()).toMatchObject({ x: 20, y: 20 })
    fireEvent.pointerUp(document, touch(200, 150))

    fireEvent.pointerDown(handle, touch(300, 150))
    fireEvent.pointerMove(document, touch(400, 200))
    expect(lastProps()).toMatchObject({ width: 30, height: 30 })
  })

  // Otherwise the element would jump to wherever the next touch lands.
  it('lets go when the touch ends or is taken over, and ignores another finger', () => {
    const { area } = setup()
    fireEvent.pointerDown(area, touch(100, 100, 3))
    fireEvent.pointerMove(document, touch(900, 400, 4))
    for (const end of [fireEvent.pointerUp, fireEvent.pointerCancel]) {
      fireEvent.pointerDown(area, touch(100, 100, 3))
      end(document, touch(100, 100, 3))
      fireEvent.pointerMove(document, touch(500, 500, 3))
    }

    expect(dispatch).not.toHaveBeenCalled()
  })
})
