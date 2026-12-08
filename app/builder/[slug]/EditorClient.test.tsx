// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, waitFor, cleanup, fireEvent } from '@testing-library/react'
import type { Data } from '@measured/puck'

// Puck measures layout and reads media queries the moment it is imported.
vi.hoisted(() => {
  const g = globalThis as Record<string, unknown>
  g.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  g.matchMedia = (media: string) => ({
    matches: false,
    media,
    addEventListener() {},
    removeEventListener() {},
    addListener() {},
    removeListener() {},
  })
})

import { EditorClient } from './EditorClient'

// Shaped like the live Home page: a root saved as `{}` (Puck rewrites it to
// `{ props: {} }` on load) and two blocks whose resolveData fetches live photos
// and testimonials into `resolved*` props as soon as the editor opens.
// Puck caches resolveData results by block id across mounts, so every test
// gets its own ids or later tests would never fetch.
let mounts = 0
function savedHome(): Data {
  mounts++
  return {
    root: {},
    content: [
      { type: 'PortfolioGrid', props: { id: `grid-${mounts}`, category: 'all' } },
      { type: 'LiveTestimonials', props: { id: `quotes-${mounts}`, stickyPhotoScroll: false } },
    ],
  }
}

const liveApi = vi.fn(async () =>
  new Response(JSON.stringify({ photos: [{ id: 1 }], testimonials: [{ id: 2, quote: 'Lovely' }] }), { status: 200 }),
)

beforeEach(() => {
  vi.stubGlobal('fetch', liveApi)
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  liveApi.mockClear()
})

function openEditor() {
  return render(
    <EditorClient
      slug="home-builder"
      title="Home"
      published
      hasDraft={false}
      initialData={savedHome()}
      promotedRoute={null}
    />,
  )
}

// Both blocks have fetched and Puck has had a moment to report the result.
async function waitForLiveData() {
  await waitFor(() => expect(liveApi).toHaveBeenCalledTimes(2))
  await new Promise((r) => setTimeout(r, 300))
}

describe('EditorClient unsaved-changes tracking', () => {
  it('does not report unsaved changes, or warn on leaving, when a page is only opened', async () => {
    const addListener = vi.spyOn(window, 'addEventListener')
    openEditor()
    await waitForLiveData()

    expect(screen.queryByText('Unsaved changes')).toBeNull()
    expect(screen.getByText('Live on site')).toBeTruthy()
    expect(addListener.mock.calls.filter(([type]) => type === 'beforeunload')).toEqual([])
    addListener.mockRestore()
  })
})

describe('EditorClient preview', () => {
  // The tab has to be opened by the click itself. Safari refuses one opened after the save.
  const openPreview = async (saveStatus: number) => {
    const tab = { opener: {} as unknown, location: { href: '' }, close: vi.fn() }
    const opened = vi.fn(() => tab)
    let openedBeforeSaving = false
    vi.stubGlobal('open', opened)
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      if (!String(url).includes('/api/builder/save')) return liveApi()
      openedBeforeSaving = opened.mock.calls.length > 0
      return new Response('{}', { status: saveStatus })
    }))
    openEditor()
    await waitForLiveData()
    fireEvent.click(screen.getByRole('button', { name: 'Preview' }))
    await new Promise((r) => setTimeout(r, 300))
    return { tab, openedBeforeSaving: () => openedBeforeSaving }
  }

  it('opens the tab at the click and sends it to the preview once the draft is saved', async () => {
    const { tab, openedBeforeSaving } = await openPreview(200)

    expect(openedBeforeSaving()).toBe(true)
    expect(tab.location.href).toBe('/api/builder-preview?slug=home-builder')
    expect(tab.opener).toBeNull()
    expect(tab.close).not.toHaveBeenCalled()
  })

  // Publish is the only button that may change what visitors see.
  it('keeps Preview and Save draft off the site, and puts it live only on Publish', async () => {
    vi.stubGlobal('open', vi.fn(() => null))
    const sent: boolean[] = []
    vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
      if (!String(url).includes('/api/builder/save')) return liveApi()
      sent.push(JSON.parse(String(init?.body)).publish)
      return new Response('{}', { status: 200 })
    }))
    openEditor()
    await waitForLiveData()

    for (const name of ['Preview', 'Save draft', 'Publish']) {
      // Puck draws its own Publish control without a button role.
      fireEvent.click(screen.getByText(name))
      await new Promise((r) => setTimeout(r, 300))
    }

    expect(sent).toEqual([false, false, true])
  })

  // Otherwise the older saved draft opens and looks like the current page.
  it('does not open an old version when the draft could not be saved, and says why', async () => {
    const { tab } = await openPreview(401)

    expect(tab.close).toHaveBeenCalled()
    expect(tab.location.href).toBe('')
    expect(screen.getByText('You have been signed out. Sign in again, then retry.')).toBeTruthy()
  })
})
