// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react'
import { ApplyPhotoTreatment } from './ApplyPhotoTreatment'

// The photo colour treatment is baked into each photo's web renditions when it is
// processed. Photos uploaded before a change keep their old look until they are
// reprocessed, so /design offers "Apply to all photos": it rebuilds every photo's
// sizes from the original through the existing admin route, one photo at a time
// (each request stays well inside the serverless time limit).

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

type Call = { url: string; body?: unknown }

function stubFetch(ids: number[], failing: number[] = []) {
  const calls: Call[] = []
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: { method?: string; body?: string }) => {
      calls.push({ url, body: init?.body ? JSON.parse(init.body) : undefined })
      if (url.startsWith('/api/photos')) return { ok: true, json: async () => ({ docs: ids.map((id) => ({ id })) }) }
      const id = JSON.parse(init!.body!).id
      return failing.includes(id)
        ? { ok: false, status: 500, json: async () => ({ error: 'sharp could not read it' }) }
        : { ok: true, json: async () => ({ ok: true, id }) }
    }),
  )
  return calls
}

const apply = () => fireEvent.click(screen.getByRole('button', { name: /Apply to all photos/ }))

describe('Apply to all photos', () => {
  it('rebuilds every photo through the admin route, asking it to skip those already done', async () => {
    const calls = stubFetch([3, 1, 2])
    render(<ApplyPhotoTreatment />)

    apply()

    await waitFor(() => expect(screen.getByText(/Done: 3 of 3 photos/)).toBeTruthy())
    expect(calls.filter((c) => c.url === '/api/admin/regenerate-photo-sizes').map((c) => c.body)).toEqual(
      [3, 1, 2].map((id) => ({ id, onlyIfStale: true })),
    )
  })

  it('keeps going past a photo that fails, and says which one', async () => {
    stubFetch([1, 2, 3], [2])
    render(<ApplyPhotoTreatment />)

    apply()

    await waitFor(() => expect(screen.getByText(/Done: 2 of 3 photos/)).toBeTruthy())
    expect(screen.getByText(/Photo 2 failed: sharp could not read it/)).toBeTruthy()
  })

  it('says so when it cannot list the photos', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, status: 401, json: async () => ({}) })))
    render(<ApplyPhotoTreatment />)

    apply()

    await waitFor(() => expect(screen.getByText(/Could not list your photos/)).toBeTruthy())
  })

  // The server uses the published setting, so photos would get the old look.
  it('does nothing while there are unpublished changes', () => {
    const calls = stubFetch([1])
    render(<ApplyPhotoTreatment blocked />)

    apply()

    expect(screen.getByText(/Publish your changes first/)).toBeTruthy()
    expect(calls).toHaveLength(0)
  })
})
