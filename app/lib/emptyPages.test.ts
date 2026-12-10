import { describe, it, expect, vi, beforeEach } from 'vitest'

const find = vi.fn()
vi.mock('payload', () => ({ getPayload: async () => ({ find }) }))
vi.mock('@payload-config', () => ({ default: {} }))

const { getEmptyPages } = await import('./emptyPages')

// The pages as she has them today: each is a title and a list that fills itself.
const titleAndList = (list: string) => [{ content: { content: [{ type: 'FreeformSection' }, { type: list }] } }]
const asBuilt: Record<string, unknown[]> = {
  services: titleAndList('LiveServices'),
  testimonials: titleAndList('LiveTestimonials'),
  blog: titleAndList('LiveBlog'),
}

function given({ rows = {}, pages = asBuilt }: { rows?: Record<string, unknown[]>; pages?: Record<string, unknown[]> } = {}) {
  find.mockImplementation(async (args: { collection: string; where?: unknown }) => {
    if (args.collection !== 'pages') return { docs: rows[args.collection] ?? [] }
    const route = Object.keys(pages).find((name) => JSON.stringify(args.where).includes(`"equals":"${name}"`))
    return { docs: route ? pages[route] : [] }
  })
}

beforeEach(() => {
  find.mockReset()
})

describe('pages with nothing on them', () => {
  it('are Services, Testimonials, Blog and Booking before she has added anything', async () => {
    given()

    expect(await getEmptyPages()).toEqual(['/services', '/testimonials', '/blog', '/book'])
  })

  it('include Booking until a package has a deposit to pay', async () => {
    given({ rows: { services: [{ id: 1, depositAmount: 0 }] } })
    expect(await getEmptyPages()).toContain('/book')

    given({ rows: { services: [{ id: 1, depositAmount: 0 }, { id: 2, depositAmount: 200 }] } })
    expect(await getEmptyPages()).not.toContain('/book')
  })

  it('stop counting once there is something to list', async () => {
    given({ rows: { testimonials: [{ id: 1 }], posts: [{ id: 2 }] } })

    expect(await getEmptyPages()).toEqual(['/services', '/book'])
  })

  it('do not include a page she has written on in the website editor', async () => {
    given({
      pages: { ...asBuilt, services: [{ content: { content: [{ type: 'FreeformSection' }, { type: 'LiveServices' }, { type: 'Packages' }] } }] },
    })

    expect(await getEmptyPages()).toEqual(['/testimonials', '/blog', '/book'])
  })

  // Better a link to a quiet page than a menu that loses pages whenever the database stumbles.
  it('are none when the database cannot be read', async () => {
    find.mockRejectedValue(new Error('database down'))

    expect(await getEmptyPages()).toEqual([])
  })
})
