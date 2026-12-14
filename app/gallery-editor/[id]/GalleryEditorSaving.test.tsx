// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, act, cleanup } from '@testing-library/react'
import type { ComponentProps } from 'react'
import { GalleryEditorClient } from './GalleryEditorClient'

const upload = vi.fn()
vi.mock('@/app/lib/uploadPhoto', async (original) => ({
  ...(await original<typeof import('@/app/lib/uploadPhoto')>()),
  uploadPhotoToLibrary: (...args: unknown[]) => upload(...args),
}))

type Props = ComponentProps<typeof GalleryEditorClient>
type Save = { body: Record<string, unknown>; finish: (status?: number) => Promise<void> }

// Every gallery save waits until the test lets it finish.
let saves: Save[]
const alert = vi.fn()

const fetchMock = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
  if (init?.method !== 'PATCH') return Promise.resolve(new Response('{}', { status: 200 }))
  return new Promise<Response>((resolve) => {
    saves.push({
      body: JSON.parse(String(init.body)),
      finish: (status = 200) => act(async () => resolve(new Response('{}', { status }))),
    })
  })
})

const props: Props = {
  galleryId: 5,
  initialTitle: 'Smith Wedding',
  initialSlug: 'smith-wedding',
  initialCategory: 'weddings',
  initialStatus: 'published',
  initialTapedStyle: false,
  initialIsPasswordProtected: false,
  initialPasswordSet: false,
  initialAllowDownload: false,
  initialDownloadLimit: null,
  initialFavoritesEnabled: false,
  initialFavoritesLimit: null,
  initialFavoritesListId: null,
  initialSeoIndexable: true,
  initialClientName: '',
  initialClientEmail: 'old@example.com',
  initialEventDate: '',
  initialExpiresAt: '',
  initialCoverId: null,
  initialCoverThumb: null,
  initialHeroUrl: null,
  initialPhotos: [],
  allGalleries: [{ id: 5, title: 'Smith Wedding', status: 'published', coverThumb: null, photoCount: 0 }],
}

const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms))
const type = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } })
const rename = (title: string) => type('Gallery title', title)
const pressSave = () => act(async () => { fireEvent.keyDown(window, { key: 's', ctrlKey: true }) })

const open = (more: Partial<Props> = {}) => {
  const view = render(<GalleryEditorClient {...props} {...more} />)
  fireEvent.click(screen.getByRole('button', { name: 'Settings' }))
  return view
}

beforeEach(() => {
  saves = []
  alert.mockReset()
  upload.mockReset()
  fetchMock.mockClear()
  vi.useFakeTimers()
  vi.stubGlobal('fetch', fetchMock)
  vi.stubGlobal('alert', alert)
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('gallery editor: nothing typed is lost', () => {
  it('saves a change made while an earlier save was still running', async () => {
    open()
    rename('First')
    await wait(2500)
    rename('Second')
    await saves[0].finish()
    await wait(2500)

    expect(saves.map((s) => s.body.title)).toEqual(['First', 'Second'])
  })

  it('stops saving once everything is saved, on screen or on leaving', async () => {
    const view = open()
    rename('First')
    await wait(2500)
    await saves[0].finish()
    await wait(10_000)
    view.unmount()

    expect(saves).toHaveLength(1)
  })

  it('does not keep retrying a refused save on its own, and tries again after another change', async () => {
    open()
    rename('First')
    await wait(2500)
    await saves[0].finish(500)
    await wait(10_000)
    expect(saves).toHaveLength(1)

    rename('Second')
    await wait(2500)

    expect(saves).toHaveLength(2)
  })

  it('saves what is on screen with Ctrl+S, including the client details', async () => {
    open()
    type('Client email', 'new@example.com')
    await pressSave()

    expect(saves[0].body.clientEmail).toBe('new@example.com')
  })

  it('keeps other unsaved changes when the gallery email is sent', async () => {
    open()
    rename('Renamed')
    fireEvent.click(screen.getByRole('button', { name: 'Send Gallery Email' }))
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Send email' })) })
    await wait(2500)

    expect(saves.map((s) => s.body.title)).toEqual(['Renamed'])
  })

  // A trailing dash is trimmed when she leaves the box, which may be after autosave ran.
  it('saves the tidied web address, not the half-typed one', async () => {
    open()
    type('URL slug', 'smith-')
    await wait(2500)
    await saves[0].finish()
    fireEvent.blur(screen.getByLabelText('URL slug'))
    await wait(2500)

    expect(saves.map((s) => s.body.slug)).toEqual(['smith-', 'smith'])
  })

  it('saves a pending change when the editor is left', async () => {
    const view = open()
    rename('Renamed')
    view.unmount()

    expect(saves.map((s) => s.body.title)).toEqual(['Renamed'])
  })

  it('says so when that last save is refused', async () => {
    const view = open()
    rename('Renamed')
    view.unmount()
    await saves[0].finish(500)

    expect(alert).toHaveBeenCalledWith('The last changes to "Renamed" could not be saved. Open that gallery and check it.')
  })
})

describe('gallery editor: who can see the gallery', () => {
  // Autosave runs on every change, so it must never publish for her.
  it('saves a draft as a draft until she presses Publish', async () => {
    open({ initialStatus: 'draft' })
    rename('Renamed')
    await wait(2500)
    await saves[0].finish()
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Publish' })) })

    expect(saves.map((s) => s.body.status)).toEqual(['draft', 'published'])
  })

  // Saving a password signs every client out of the gallery, even if it is the same password.
  it('sends a new album password once, and leaves it alone on every other save', async () => {
    open({ initialIsPasswordProtected: true, initialPasswordSet: true })
    rename('Renamed')
    await wait(2500)
    await saves[0].finish()
    type('Gallery password', 'sunflower-field')
    fireEvent.blur(screen.getByLabelText('Gallery password'))
    await wait(2500)
    await saves[1].finish()
    rename('Renamed again')
    await wait(2500)

    expect(saves.map((s) => s.body.password)).toEqual([undefined, 'sunflower-field', undefined])
  })

  it('does not save a password she is still typing, until she presses save', async () => {
    open({ initialIsPasswordProtected: true, initialPasswordSet: true })
    rename('Renamed')
    type('Gallery password', 'sun')
    await wait(10_000)
    await saves[0].finish()
    await pressSave()

    expect(saves.map((s) => s.body.password)).toEqual([undefined, 'sun'])
  })
})

describe('gallery editor: photos still uploading', () => {
  // A category is what puts a photo on the public portfolio.
  it('gives a client photo no category, even in a gallery that has one', async () => {
    upload.mockResolvedValue({ id: 41 })
    const view = open()
    const files = [new File(['a'], 'a.jpg', { type: 'image/jpeg' })]

    await act(async () => { fireEvent.change(view.container.querySelector('input[type="file"]')!, { target: { files } }) })

    expect(upload.mock.calls.map(([, opts]) => opts?.category)).toEqual([undefined])
  })

  // A wedding is hundreds of files; one that has arrived must not depend on the last one.
  it('asks before the tab is closed, and keeps each photo as it arrives', async () => {
    let arrive: (doc: { id: number }) => void = () => {}
    upload
      .mockReturnValueOnce(new Promise((resolve) => { arrive = resolve }))
      .mockReturnValueOnce(new Promise(() => {}))
    const view = open()
    const closingTabAsks = () => !window.dispatchEvent(new Event('beforeunload', { cancelable: true }))
    const files = [new File(['a'], 'a.jpg', { type: 'image/jpeg' }), new File(['b'], 'b.jpg', { type: 'image/jpeg' })]

    await act(async () => { fireEvent.change(view.container.querySelector('input[type="file"]')!, { target: { files } }) })
    expect(closingTabAsks()).toBe(true)
    await act(async () => { arrive({ id: 41 }) })
    view.unmount()

    expect(saves.map((s) => s.body.photos)).toEqual([[{ photo: 41 }]])
  })
})