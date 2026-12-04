import { describe, it, expect, vi, beforeEach } from 'vitest'

// What the page list in /builder does to her pages. A stand-in database holds them.

type Page = { id: number; title: string; slug: string; [field: string]: unknown }
const pages: Page[] = []
const matches = (page: Page, where: Record<string, unknown>): boolean =>
  Object.entries(where).every(([field, rule]) => {
    if (field === 'and') return (rule as Record<string, unknown>[]).every((part) => matches(page, part))
    const { equals, not_equals } = rule as { equals?: unknown; not_equals?: unknown }
    return equals !== undefined ? page[field] === equals : page[field] !== not_equals
  })
const payload = {
  find: async ({ where }: { where: Record<string, unknown> }) => ({ docs: pages.filter((page) => matches(page, where)) }),
  findByID: async ({ id }: { id: number }) => pages.find((page) => page.id === id),
  update: async ({ id, data }: { id: number; data: Partial<Page> }) => Object.assign(pages.find((page) => page.id === id)!, data),
  create: async ({ data }: { data: Omit<Page, 'id'> }) => {
    // The database refuses a web address that is already taken.
    if (pages.some((page) => page.slug === data.slug)) throw new Error('duplicate slug')
    pages.push({ ...(data as Page), id: pages.length + 1 })
  },
}
vi.mock('@/app/lib/builderAuth', () => ({ requireBuilderUser: async () => ({ payload }) }))
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }))

const { POST: settings } = await import('./settings/route')
const { POST: duplicate } = await import('./duplicate/route')
const { POST: rename } = await import('./rename/route')
const { Pages } = await import('@/collections/Pages')

const send = (route: (request: Request) => Promise<Response>, body: object) =>
  route(new Request('https://x.test/api/builder', { method: 'POST', body: JSON.stringify(body) }))
const homePages = () => pages.filter((page) => page.isHomepage).map((page) => page.slug)

beforeEach(() => {
  pages.length = 0
  pages.push(
    { id: 1, title: 'Home', slug: 'home', isHomepage: true, published: true, content: 'live words' },
    { id: 2, title: 'Minis', slug: 'minis', published: true, content: 'live words', draftContent: 'new words' },
  )
})

describe('managing pages', () => {
  it('keeps exactly one home page when she chooses another', async () => {
    await send(settings, { id: 2, isHomepage: true })

    expect(homePages()).toEqual(['minis'])
  })

  it('leaves the home page alone when she adds a page to the menu', async () => {
    await send(settings, { id: 2, showInNav: true })

    expect(homePages()).toEqual(['home'])
  })

  it('copies what she last worked on to a page of its own that is not live', async () => {
    const first = await send(duplicate, { id: 2 })
    const second = await send(duplicate, { id: 2 })

    expect([first.status, second.status]).toEqual([200, 200])
    expect(pages.slice(2)).toEqual([
      expect.objectContaining({ content: 'new words', published: false }),
      expect.objectContaining({ content: 'new words', published: false }),
    ])
    expect(new Set(pages.map((page) => page.slug)).size).toBe(4)
  })

  // Links to the page that are already out in the world must keep working.
  it('keeps the web address when she renames a page', async () => {
    await send(rename, { id: 2, title: 'Spring Minis' })

    expect(pages[1]).toMatchObject({ title: 'Spring Minis', slug: 'minis' })
  })

  it('lets only one page replace a real page of the site', async () => {
    pages[0].promotedRoute = 'about'
    const guard = Pages.hooks!.beforeChange![0]
    const claim = (originalDoc: Page) => guard({ data: { promotedRoute: 'about' }, originalDoc, req: { payload } } as never)

    await expect(claim(pages[1])).rejects.toThrow('"Home" is already promoted to /about')
    await expect(claim(pages[0])).resolves.toBeTruthy()
  })
})
