// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup, act } from '@testing-library/react'

vi.mock('next/link', () => ({ default: ({ children, href }: { children: React.ReactNode; href: string }) => <a href={href}>{children}</a> }))

import { PhotoGridView } from './PhotoGridView'

const reply = (status: number, body: unknown) => ({ ok: status < 400, status, json: async () => body })
const found = (title: string) => reply(200, { docs: [{ id: title.length, filename: `${title}.jpg`, title }], totalDocs: 1, totalPages: 1 })

// Each photo request waits to be answered by the test, in whatever order it likes.
let asked: ((answer: ReturnType<typeof reply>) => Promise<void>)[]

beforeEach(() => {
  asked = []
  vi.stubGlobal('fetch', vi.fn((url: string) => {
    if (!url.startsWith('/api/photos')) return Promise.resolve(reply(200, { docs: [] }))
    return new Promise((resolve) => asked.push((answer) => act(async () => resolve(answer))))
  }))
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const choose = (category: string) => act(async () => { fireEvent.click(screen.getByRole('button', { name: new RegExp(`^${category}$`, 'i') })) })

describe('photo library loading', () => {
  // A refused request used to look exactly like an empty library.
  it.each([
    [401, 'You have been signed out. Sign in again, then reload this page.'],
    [500, "Couldn't load photos. Please try again."],
  ])('says why when the photos are refused (%i)', async (status, message) => {
    render(<PhotoGridView />)
    await asked[0](reply(status, { errors: [{ message: 'no' }] }))

    expect(screen.getByRole('alert').textContent).toBe(message)
    expect(screen.queryByText(/0 photos/)).toBeNull()
  })

  it('removes the message once photos load again', async () => {
    render(<PhotoGridView />)
    await asked[0](reply(500, {}))
    await choose('weddings')
    await asked[1](found('Wedding'))

    expect(screen.queryByRole('alert')).toBeNull()
  })

  // A slow answer for an earlier filter must not replace the one on screen.
  it('ignores an answer that arrives after a newer one', async () => {
    render(<PhotoGridView />)
    await choose('weddings')
    await asked[1](found('Wedding'))
    await asked[0](found('Everything'))

    expect(screen.getByText('Wedding')).toBeTruthy()
    expect(screen.queryByText('Everything')).toBeNull()
  })
})
