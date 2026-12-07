// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react'
import type { Post } from '@/payload-types'

vi.mock('next/link', () => ({ default: ({ children, href }: { children: React.ReactNode; href: string }) => <a href={href}>{children}</a> }))
vi.mock('./BlogPostSidebar', () => ({ BlogPostSidebar: () => null }))
// The canvas is Puck; here it only needs to report an edit the way typing does.
vi.mock('./BlogPostCanvas', () => ({
  BlogPostCanvas: ({ post, onEdit }: { post: Post; onEdit: (e: object, o: { debounce: boolean }) => void }) => (
    <button type="button" onClick={() => onEdit({ title: `typed in ${post.id}`, category: null, coverImageId: null, body: { content: [], root: {} } }, { debounce: true })}>
      type
    </button>
  ),
}))

import { BlogEditorShell } from './BlogEditorShell'

const reply = (body: object, status = 200) => new Response(JSON.stringify(body), { status })
const api = vi.fn<typeof fetch>()
const sent = () => api.mock.calls.map(([, init]) => JSON.parse(String(init?.body)))

const post = (id: number, slug = `post-${id}`) => ({ id, title: `Post ${id}`, slug, status: 'draft', excerpt: '', publishedAt: '2026-11-01T12:00:00.000Z' }) as Post

beforeEach(() => {
  api.mockReset().mockImplementation(async () => reply({ ok: true, slug: 'post-7' }))
  window.history.replaceState(null, '', '/blog-editor/post-7')
  vi.stubGlobal('fetch', api)
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

// True when the browser would ask "leave this page?".
const closingTabAsks = () => !window.dispatchEvent(new Event('beforeunload', { cancelable: true }))

// Closing the tab stops the page before the waiting save can run.
describe('closing the tab', () => {
  it('asks first while a change is not yet saved', () => {
    render(<BlogEditorShell selectedPost={post(7)} />)
    expect(closingTabAsks()).toBe(false)

    fireEvent.click(screen.getByText('type'))

    expect(closingTabAsks()).toBe(true)
  })
})

// Typing saves after a short pause. Leaving the post inside that pause used to drop the words.
describe('leaving a post with a change still waiting to save', () => {
  it('saves it to that post when another post is opened', () => {
    const view = render(<BlogEditorShell selectedPost={post(7)} />)
    fireEvent.click(screen.getByText('type'))
    expect(api).not.toHaveBeenCalled()

    view.rerender(<BlogEditorShell selectedPost={post(8)} />)

    expect(sent()).toEqual([expect.objectContaining({ id: 7, patch: expect.objectContaining({ title: 'typed in 7' }) })])
  })

  it('saves it when the editor is left altogether', () => {
    const view = render(<BlogEditorShell selectedPost={post(7)} />)
    fireEvent.click(screen.getByText('type'))

    view.unmount()

    expect(sent()).toEqual([expect.objectContaining({ id: 7 })])
  })

  it('says so when that save fails', async () => {
    api.mockImplementation(async () => reply({}, 500))
    const alert = vi.fn()
    vi.stubGlobal('alert', alert)
    const view = render(<BlogEditorShell selectedPost={post(7)} />)
    fireEvent.click(screen.getByText('type'))

    view.rerender(<BlogEditorShell selectedPost={post(8)} />)

    await waitFor(() => expect(alert).toHaveBeenCalledWith('The last change to "typed in 7" could not be saved. Open that post and check it.'))
  })
})

describe('publishing a post', () => {
  const publish = () => fireEvent.click(screen.getByRole('button', { name: 'Publish Post' }))

  it('sends the words still waiting to save, as published', async () => {
    render(<BlogEditorShell selectedPost={post(7)} />)
    fireEvent.click(screen.getByText('type'))

    publish()

    await screen.findByRole('button', { name: 'Update Published Post' })
    expect(sent()).toEqual([expect.objectContaining({ id: 7, publish: true, patch: expect.objectContaining({ title: 'typed in 7' }) })])
  })

  it('does not call it saved or published when the save fails', async () => {
    api.mockImplementation(async () => reply({}, 500))
    render(<BlogEditorShell selectedPost={post(7)} />)

    publish()

    expect(await screen.findByText('Failed to save')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Publish Post' })).toBeTruthy()
  })
})

describe('post settings', () => {
  const changeSlug = (value: string) => {
    fireEvent.click(screen.getByRole('button', { name: 'Post Settings' }))
    const field = screen.getByLabelText('URL Slug')
    fireEvent.change(field, { target: { value } })
    fireEvent.blur(field)
  }

  // The panel reopened showing the old values, and the page kept the old address.
  it('keeps a saved web address, and moves the editor to it', async () => {
    api.mockImplementation(async () => reply({ ok: true, slug: 'spring-weddings' }))
    render(<BlogEditorShell selectedPost={post(7)} />)

    changeSlug('Spring Weddings')
    await waitFor(() => expect(window.location.pathname).toBe('/blog-editor/spring-weddings'))
    fireEvent.click(screen.getByRole('button', { name: 'Close' }))
    fireEvent.click(screen.getByRole('button', { name: 'Post Settings' }))

    expect((screen.getByLabelText('URL Slug') as HTMLInputElement).value).toBe('spring-weddings')
  })

  it('shows why an address was refused', async () => {
    api.mockImplementation(async () => reply({ error: 'A post needs a web address. Type at least one letter or number.' }, 400))
    render(<BlogEditorShell selectedPost={post(7)} />)

    changeSlug('!!!')

    expect((await screen.findByRole('alert')).textContent).toBe('A post needs a web address. Type at least one letter or number.')
    expect(window.location.pathname).toBe('/blog-editor/post-7')
  })
})
