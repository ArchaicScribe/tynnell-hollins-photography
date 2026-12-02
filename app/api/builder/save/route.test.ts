import { describe, it, expect, vi, beforeEach } from 'vitest'

const find = vi.fn()
const update = vi.fn()
vi.mock('@/app/lib/builderAuth', () => ({ requireBuilderUser: async () => ({ payload: { find, update } }) }))
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }))

const { POST } = await import('./route')

const save = (data: unknown) =>
  POST(new Request('https://x.test/api/builder/save', { method: 'POST', body: JSON.stringify({ slug: 'about', data, publish: true }) }))

beforeEach(() => {
  find.mockReset().mockResolvedValue({ docs: [{ id: 3 }] })
  update.mockReset().mockResolvedValue({})
})

describe('POST /api/builder/save', () => {
  it('publishes page content', async () => {
    const data = { content: [{ type: 'Text', props: { id: 'a' } }], root: {} }

    expect((await save(data)).status).toBe(200)
    expect(update.mock.calls[0][0].data.content).toEqual(data)
  })

  it('refuses content that would break the public page', async () => {
    const res = await save({ content: [null] })

    expect(res.status).toBe(400)
    expect(update).not.toHaveBeenCalled()
  })
})
