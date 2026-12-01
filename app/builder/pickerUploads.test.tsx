// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, act, cleanup } from '@testing-library/react'

// A photo upload can take a while. If the person closes the picker and goes to work on
// something else, the finished upload must not land in whatever is selected by then.

let finish: () => Promise<void>
vi.mock('@/app/lib/uploadPhoto', async (original) => ({
  ...(await original<typeof import('@/app/lib/uploadPhoto')>()),
  uploadPhotoToLibrary: () =>
    new Promise((resolve) => {
      finish = () => act(async () => { resolve({ id: 1, url: 'https://media.example/new.jpg' }) })
    }),
}))

import { ImagePickerField } from './ImagePickerField'
import { FreeformPhotoCanvasField } from './FreeformPhotoCanvasField'

beforeEach(() => {
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ docs: [] }), { status: 200 })))
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const upload = async () => {
  const input = document.querySelector<HTMLInputElement>('input[type="file"]')!
  await act(async () => {
    fireEvent.change(input, { target: { files: [new File(['x'], 'new.jpg', { type: 'image/jpeg' })] } })
  })
}
const press = (name: string | RegExp) => act(async () => { fireEvent.click(screen.getByRole('button', { name })) })

describe.each([
  ['block photo field', (onChange: () => void) => <ImagePickerField onChange={onChange} />, 'Choose Image'],
  ['freeform photo canvas', (onChange: () => void) => <FreeformPhotoCanvasField value={[]} onChange={onChange} />, /Add Photo/],
] as const)('the %s', (_name, field, opener) => {
  it('places an uploaded photo while the picker is still open', async () => {
    const onChange = vi.fn()
    render(field(onChange))
    await press(opener)
    await upload()
    await finish()

    expect(onChange).toHaveBeenCalledOnce()
  })

  it('changes nothing when the picker was closed before the upload finished', async () => {
    const onChange = vi.fn()
    render(field(onChange))
    await press(opener)
    await upload()
    await act(async () => { fireEvent.keyDown(document, { key: 'Escape' }) })
    await finish()

    expect(onChange).not.toHaveBeenCalled()
  })

  it('changes nothing when it has left the screen before the upload finished', async () => {
    const onChange = vi.fn()
    const view = render(field(onChange))
    await press(opener)
    await upload()
    view.unmount()
    await finish()

    expect(onChange).not.toHaveBeenCalled()
  })
})

describe('the freeform photo library', () => {
  it('says the sign-in has ended instead of showing no photos', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 401 })))
    render(<FreeformPhotoCanvasField value={[]} onChange={() => {}} />)
    await press(/Add Photo/)

    expect((await screen.findByRole('alert')).textContent).toBe('You have been signed out. Sign in again, then reload this page.')
    expect(screen.queryByText(/No photos here yet/)).toBeNull()
  })
})
