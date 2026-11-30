// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react'

vi.mock('next/link', () => ({ default: ({ children, href }: { children: React.ReactNode; href: string }) => <a href={href}>{children}</a> }))

import * as grid from './PhotoGridView'

const PhotoGridView = (grid as unknown as { default?: React.FC; PhotoGridView?: React.FC }).PhotoGridView
  ?? (grid as unknown as { default: React.FC }).default
const REASON = 'This photo is in the gallery "Smith wedding". Remove it from that gallery first, then delete it.'
const reply = (status: number, body: unknown) => ({ ok: status < 400, status, json: async () => body })

beforeEach(() => {
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    if (init?.method === 'DELETE') return reply(409, { errors: [{ message: REASON }] })
    if (url.startsWith('/api/photos')) return reply(200, { docs: [{ id: 7, filename: 'a.jpg', title: 'A' }], totalDocs: 1, totalPages: 1 })
    return reply(200, { docs: [] })
  }))
})
afterEach(() => vi.unstubAllGlobals())

describe('PhotoGridView delete', () => {
  it('says why a photo was not deleted, and keeps it in the grid', async () => {
    render(<PhotoGridView />)
    const remove = await screen.findByRole('button', { name: 'Delete this photo' })
    fireEvent.click(remove)
    const confirm = screen.getAllByRole('button').find((b) => /^(delete|yes|confirm)/i.test(b.textContent?.trim() ?? ''))!
    fireEvent.click(confirm)

    await waitFor(() => expect(within(screen.getByRole('alert')).getByText(REASON)).toBeTruthy())
    expect(screen.getByRole('button', { name: 'Delete this photo' })).toBeTruthy()
  })
})
