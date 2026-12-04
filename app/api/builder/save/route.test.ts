import { describe, it, expect, vi, beforeEach } from 'vitest'

const find = vi.fn()
const update = vi.fn()
vi.mock('@/app/lib/builderAuth', () => ({ requireBuilderUser: async () => ({ payload: { find, update } }) }))
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }))

const { POST } = await import('./route')

const save = (data: unknown, publish = true) =>
  POST(new Request('https://x.test/api/builder/save', { method: 'POST', body: JSON.stringify({ slug: 'about', data, publish }) }))
const data = { content: [{ type: 'Text', props: { id: 'a' } }], root: {} }

beforeEach(() => {
  find.mockReset().mockResolvedValue({ docs: [{ id: 3 }] })
  update.mockReset().mockResolvedValue({})
})

describe('POST /api/builder/save', () => {
  it('keeps a saved draft apart from the live page', async () => {
    expect((await save(data, false)).status).toBe(200)

    expect(update.mock.calls[0][0].data).toEqual({ draftContent: data })
  })

  it('makes the page live on Publish and drops the old draft', async () => {
    expect((await save(data)).status).toBe(200)

    expect(update.mock.calls[0][0].data).toEqual({ content: data, draftContent: null, published: true })
  })

  it('does not report a save that failed as saved', async () => {
    update.mockRejectedValue(new Error('database down'))
    vi.spyOn(console, 'error').mockImplementation(() => {})

    expect((await save(data)).status).toBe(500)
  })

  it('refuses content that would break the public page', async () => {
    const res = await save({ content: [null] })

    expect(res.status).toBe(400)
    expect(update).not.toHaveBeenCalled()
  })
})
