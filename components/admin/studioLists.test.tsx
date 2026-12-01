// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, act, cleanup, waitFor } from '@testing-library/react'

vi.mock('next/link', () => ({ default: ({ children, href }: { children: React.ReactNode; href: string }) => <a href={href}>{children}</a> }))

import { GalleryGridView } from './GalleryGridView'
import { TestimonialsGridView } from './TestimonialsGridView'
import { Dashboard } from './Dashboard'
import { PortfolioTab } from '@/app/builder/PortfolioTab'
import { ImagePickerField } from '@/app/builder/ImagePickerField'

const SIGNED_OUT = 'You have been signed out. Sign in again, then reload this page.'
const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status })
const api = (answer: (url: string, init?: RequestInit) => Response) =>
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => answer(String(url), init)))

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

// A refused request used to be shown as having nothing at all.
describe('studio lists that cannot load', () => {
  it.each([
    ['collections list', GalleryGridView, /No collections yet/],
    ['testimonials list', TestimonialsGridView, /No testimonials yet/],
    ['collections tab', PortfolioTab, /No collections yet/],
  ] as const)('the %s says the sign-in has ended', async (_name, View, empty) => {
    api(() => reply(401, { errors: [] }))
    render(<View />)

    expect((await screen.findByRole('alert')).textContent).toBe(SIGNED_OUT)
    expect(screen.queryByText(empty)).toBeNull()
  })

  it('the photo picker says so too', async () => {
    api(() => reply(401, {}))
    render(<ImagePickerField onChange={() => {}} />)
    fireEvent.click(screen.getByRole('button', { name: 'Choose Image' }))

    expect((await screen.findByRole('alert')).textContent).toBe(SIGNED_OUT)
    expect(screen.queryByText(/No photos here yet/)).toBeNull()
  })

  it('the dashboard does not claim there is nothing', async () => {
    api(() => reply(500, {}))
    render(<Dashboard />)

    await waitFor(() => expect(screen.getByText("Couldn't load collections.")).toBeTruthy())
    expect(screen.getByText("Couldn't load photos.")).toBeTruthy()
    expect(screen.queryByText(/No collections yet|No photos yet/)).toBeNull()
  })
})

describe.each([
  ['collections list', GalleryGridView, (title: string) => ({ id: title.length, title })],
  ['testimonials list', TestimonialsGridView, (title: string) => ({ id: title.length, clientName: title, quote: 'q' })],
] as const)('the %s while filtering', (_name, View, row) => {
  let asked: ((answer: Response) => Promise<void>)[]
  const found = (title: string) => reply(200, { docs: [row(title)], totalDocs: 1, totalPages: 1 })

  beforeEach(() => {
    asked = []
    vi.stubGlobal('fetch', vi.fn(() => new Promise<Response>((resolve) => asked.push((answer) => act(async () => {
      resolve(answer)
      // Reading the answer takes a turn of the event loop.
      await new Promise((done) => setTimeout(done, 20))
    })))))
  })

  // Pressing a filter that is already chosen would ask nothing, so the second button is used.
  const filterAgain = () => act(async () => {
    fireEvent.click(screen.getAllByRole('button', { pressed: false })[0])
  })

  it('ignores an answer that arrives after a newer one', async () => {
    render(<View />)
    await filterAgain()
    await asked[1](found('Newer'))
    await asked[0](found('Older one'))

    expect(screen.getByText('Newer')).toBeTruthy()
    expect(screen.queryByText('Older one')).toBeNull()
  })

  it('removes the error once a later load works', async () => {
    render(<View />)
    await asked[0](reply(500, {}))
    expect(screen.getByRole('alert')).toBeTruthy()
    await filterAgain()
    await asked[1](found('Newer'))

    expect(screen.queryByRole('alert')).toBeNull()
  })
})

const NOT_SAVED = "Couldn't save the new order - please try again."
const two = { docs: [{ id: 1, title: 'First' }, { id: 2, title: 'Second' }], totalDocs: 2, totalPages: 1 }

const drag = async (from: string, to: string) => {
  const card = (title: string) => screen.getByText(title).closest('[draggable]') as HTMLElement
  const dataTransfer = { effectAllowed: '', dropEffect: '' }
  await act(async () => { fireEvent.dragStart(card(from), { dataTransfer }) })
  await act(async () => { fireEvent.drop(card(to), { dataTransfer }) })
}

describe.each([
  ['collections list', GalleryGridView],
  ['collections tab', PortfolioTab],
] as const)('reordering in the %s', (_name, View) => {
  it.each([
    ['refused', () => Promise.resolve(reply(401, {}))],
    ['cut off', () => Promise.reject(new TypeError('offline'))],
  ])('says so when the save is %s, and shows the stored order again', async (_how, patch) => {
    let loads = 0
    vi.stubGlobal('fetch', vi.fn((_url: string, init?: RequestInit) => {
      if (init?.method === 'PATCH') return patch()
      loads++
      return Promise.resolve(reply(200, two))
    }))
    render(<View />)
    await screen.findByText('First')
    const before = loads

    await drag('Second', 'First')

    await waitFor(() => expect(screen.getByRole('alert').textContent).toBe(NOT_SAVED), { timeout: 3000 })
    await waitFor(() => expect(loads).toBeGreaterThan(before))
    expect(screen.queryByText('Saving order...')).toBeNull()
  })
})
