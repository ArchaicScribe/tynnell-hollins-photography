import { describe, it, expect, vi, beforeEach } from 'vitest'

// Preview shows unpublished pages. It was switched on by a browser cookie alone, which signing
// out did not remove, so the drafts stayed visible in that browser.

const draft = vi.hoisted(() => ({ on: true }))
const readHeaders = vi.hoisted(() => vi.fn(async () => new Headers()))
const auth = vi.hoisted(() => vi.fn())
vi.mock('next/headers', () => ({ draftMode: async () => ({ isEnabled: draft.on }), headers: readHeaders }))
vi.mock('payload', () => ({ getPayload: async () => ({ auth }) }))
vi.mock('@payload-config', () => ({ default: {} }))

import { isPreviewMode } from './builderPreview'

beforeEach(() => {
  draft.on = true
  readHeaders.mockClear()
  auth.mockReset().mockResolvedValue({ user: { id: 1 } })
})

describe('draft preview', () => {
  it('shows drafts to someone signed in', async () => {
    expect(await isPreviewMode()).toBe(true)
  })

  it('shows the published page once they have signed out', async () => {
    auth.mockResolvedValue({ user: null })

    expect(await isPreviewMode()).toBe(false)
  })

  it('shows the published page when the sign-in cannot be checked', async () => {
    auth.mockRejectedValue(new Error('database down'))

    expect(await isPreviewMode()).toBe(false)
  })

  // Reading the request headers would stop public pages being cached.
  it('asks nothing of an ordinary visitor', async () => {
    draft.on = false

    expect(await isPreviewMode()).toBe(false)
    expect(readHeaders).not.toHaveBeenCalled()
    expect(auth).not.toHaveBeenCalled()
  })
})
