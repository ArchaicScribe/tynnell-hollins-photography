import { describe, it, expect, vi, beforeEach } from 'vitest'

const updateMock = vi.fn()
const requireBuilderUserMock = vi.fn()

// The one post in the database, and the addresses other posts already use.
let row: Record<string, unknown>
const takenByOthers = ['taken-address']
const findByID = async () => ({ ...row })
const find = async ({ where }: { where: { and: [{ slug: { equals: string } }, unknown] } }) => ({
  docs: takenByOthers.includes(where.and[0].slug.equals) ? [{ id: 2 }] : [],
})

vi.mock('@/app/lib/builderAuth', () => ({
  requireBuilderUser: (...args: unknown[]) => requireBuilderUserMock(...args),
}))

const { POST } = await import('./route')

function makeRequest(body: unknown): Request {
  return new Request('https://tynnellhollinsphotography.com/api/blog-editor/save', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
}

beforeEach(() => {
  vi.clearAllMocks()
  requireBuilderUserMock.mockResolvedValue({ payload: { update: updateMock, findByID, find } })
  row = { id: 1, slug: 'a-post', status: 'draft' }
  updateMock.mockImplementation(async ({ data }) => (row = { ...row, ...data }))
})

describe('POST /api/blog-editor/save - post body', () => {
  it('refuses a body that would break the public post', async () => {
    const res = await POST(makeRequest({ id: 1, patch: { body: { content: [null] } } }))

    expect(res.status).toBe(400)
    expect(updateMock).not.toHaveBeenCalled()
  })

  it('saves a body with the right outline, and lets it be cleared', async () => {
    const body = { content: [{ type: 'Text', props: { id: 'a' } }], root: {} }

    expect((await POST(makeRequest({ id: 1, patch: { body } }))).status).toBe(200)
    expect((await POST(makeRequest({ id: 1, patch: { body: null } }))).status).toBe(200)
  })
})

describe('POST /api/blog-editor/save - validation', () => {
  it('rejects a missing post id', async () => {
    const res = await POST(makeRequest({ patch: { title: 'Hi' } }))
    expect(res.status).toBe(400)
    expect(updateMock).not.toHaveBeenCalled()
  })

  it('rejects when there is nothing to save', async () => {
    const res = await POST(makeRequest({ id: 1, patch: {} }))
    expect(res.status).toBe(400)
    expect(updateMock).not.toHaveBeenCalled()
  })

  it('rejects invalid JSON', async () => {
    const res = await POST(new Request('https://tynnellhollinsphotography.com/api/blog-editor/save', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{not json',
    }))
    expect(res.status).toBe(400)
  })

  it('drops fields not in the allowed list', async () => {
    await POST(makeRequest({ id: 1, patch: { title: 'Hi', status: 'published', notAField: true } }))
    expect(updateMock).toHaveBeenCalledWith(expect.objectContaining({
      data: { title: 'Hi' },
    }))
  })
})

describe('POST /api/blog-editor/save - happy path', () => {
  it('saves a patch without touching status', async () => {
    const res = await POST(makeRequest({ id: 1, patch: { title: 'Updated Title' } }))
    expect(res.status).toBe(200)
    expect(updateMock).toHaveBeenCalledWith({
      collection: 'posts',
      id: 1,
      data: { title: 'Updated Title' },
    })
  })

  it('sets status to published when publish is true', async () => {
    const res = await POST(makeRequest({ id: 1, patch: { title: 'Updated Title' }, publish: true }))
    expect(res.status).toBe(200)
    expect(updateMock).toHaveBeenCalledWith({
      collection: 'posts',
      id: 1,
      data: { title: 'Updated Title', status: 'published' },
    })
  })

  it('allows publish with no other field changes', async () => {
    const res = await POST(makeRequest({ id: 1, patch: {}, publish: true }))
    expect(res.status).toBe(200)
    expect(updateMock).toHaveBeenCalledWith({
      collection: 'posts',
      id: 1,
      data: { status: 'published' },
    })
  })

  it('returns 500 when the update throws', async () => {
    updateMock.mockRejectedValue(new Error('DB down'))
    const res = await POST(makeRequest({ id: 1, patch: { title: 'x' } }))
    expect(res.status).toBe(500)
  })
})

// The slug is the post's web address. Only a new post's empty slug was ever tidied.
describe('POST /api/blog-editor/save - web address', () => {
  it('tidies a typed address into a usable one', async () => {
    await POST(makeRequest({ id: 1, patch: { slug: '  Spring Weddings!  ' } }))

    expect(updateMock.mock.calls[0][0].data).toEqual({ slug: 'spring-weddings' })
  })

  it.each(['', '   ', '!!!'])('refuses %j, which would leave the post with no address', async (slug) => {
    const res = await POST(makeRequest({ id: 1, patch: { slug } }))

    expect(res.status).toBe(400)
    expect((await res.json()).error).toBe('A post needs a web address. Type at least one letter or number.')
    expect(updateMock).not.toHaveBeenCalled()
  })
})

// Autosave runs while she types, so on a post visitors can see it must not change the post itself.
describe('POST /api/blog-editor/save - a post already on the site', () => {
  beforeEach(() => {
    row = { id: 1, slug: 'a-post', status: 'published', title: 'Live title', excerpt: 'Live summary' }
  })

  it('keeps her changes off the site until she presses Update', async () => {
    await POST(makeRequest({ id: 1, patch: { title: 'Half a tho' } }))
    await POST(makeRequest({ id: 1, patch: { excerpt: 'New summary' } }))
    expect(row).toMatchObject({ title: 'Live title', excerpt: 'Live summary' })

    await POST(makeRequest({ id: 1, patch: { title: 'New title' }, publish: true }))

    expect(row).toMatchObject({ title: 'New title', excerpt: 'New summary', draftEdits: null })
  })

  it('comes off the site when she takes it down, keeping the changes that were waiting', async () => {
    await POST(makeRequest({ id: 1, patch: { title: 'New title' } }))

    const res = await POST(makeRequest({ id: 1, patch: {}, unpublish: true }))

    expect(res.status).toBe(200)
    expect(row).toMatchObject({ status: 'draft', title: 'New title', draftEdits: null })
  })

  // Accepted now, it would make every later Update fail.
  it('refuses a web address another post already has', async () => {
    const res = await POST(makeRequest({ id: 1, patch: { slug: 'taken address' } }))

    expect(res.status).toBe(400)
    expect(updateMock).not.toHaveBeenCalled()
  })
})