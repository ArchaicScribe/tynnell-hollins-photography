// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, fireEvent, act, cleanup } from '@testing-library/react'
import { ImagePickerField } from './ImagePickerField'
import { DesignSections } from './DesignPanelShared'
import { DEFAULT_THEME } from '@/app/lib/siteTheme'

// The library's usual choice is a 1200 x 900 JPEG copy cut from the middle, which crops a
// wide logo and fills its see-through parts with black.

const photo = {
  id: 1,
  filename: 'logo.png',
  url: 'https://media.example/logo.png',
  sizes: { card: { url: 'https://media.example/logo-1200x900.jpg' } },
}

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

async function pick(props: { keepOriginal?: boolean }) {
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ docs: [photo] }), { status: 200 })))
  const chosen = vi.fn()
  render(<ImagePickerField onChange={chosen} {...props} />)
  await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Choose Image' })) })
  await act(async () => { fireEvent.click(await screen.findByRole('button', { name: /logo/ })) })
  return chosen.mock.calls[0][0]
}

describe('choosing a logo', () => {
  it('keeps the uploaded file when asked to', async () => {
    expect(await pick({ keepOriginal: true })).toBe(photo.url)
  })

  it('still gives photo blocks the web copy', async () => {
    expect(await pick({})).toBe(photo.sizes.card.url)
  })

  it.each([['logo', 2], ['watermark', 1]])('the %s section asks for the uploaded file', (section, pickers) => {
    const asked: unknown[] = []
    const Picker = (props: { keepOriginal?: boolean }) => {
      asked.push(props.keepOriginal)
      return null
    }
    render(<DesignSections theme={DEFAULT_THEME} set={() => {}} open={section} setOpen={() => {}} ImagePickerField={Picker} />)

    expect(asked).toEqual(Array(pickers).fill(true))
  })
})
