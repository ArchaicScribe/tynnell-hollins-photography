import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import type { Data } from '@measured/puck'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { Render } from '@measured/puck/rsc'

// Public pages used to fill their live blocks by calling the live site over HTTP. A call that
// failed left the section empty and that copy of the page was saved, and a preview showed the
// live site's content. Pages now read the database directly.

const find = vi.fn()
const findGlobal = vi.fn()
vi.mock('payload', () => ({ getPayload: async () => ({ find, findGlobal }) }))
vi.mock('@payload-config', () => ({ default: {} }))

const { resolveBlockData, serverConfig } = await import('./resolveBlockData')
const { config } = await import('./puck.config')

type Props = Record<string, unknown>
const block = (type: string, props: Props = {}) => ({ type, props: { id: `${type}-1`, ...props } })
const resolved = async (type: string, props?: Props) =>
  (await resolveBlockData({ root: {}, content: [block(type, props)] } as Data)).content[0].props as Props

const rows: Record<string, unknown[]> = {
  services: [{ id: 1, title: 'Portraits', features: [{ feature: 'One hour' }] }],
  testimonials: [{ id: 2, clientName: 'Sam', quote: 'Lovely' }],
  posts: [{ id: 3, title: 'Spring', slug: 'spring', category: 'weddings' }],
  galleries: [{ id: 4, title: 'Album', slug: 'album', status: 'published', photos: [] }],
  photos: [{ id: 5, title: 'A photo', url: 'https://media.example/a.jpg' }],
}
const website = vi.fn(async () => {
  throw new Error('a public page must not call the live site')
})

beforeEach(() => {
  find.mockReset().mockImplementation(async ({ collection }: { collection: string }) => ({ docs: rows[collection] ?? [] }))
  findGlobal.mockReset().mockResolvedValue({})
  website.mockClear()
  vi.stubGlobal('fetch', website)
})
afterEach(() => vi.unstubAllGlobals())

const live = [
  ['LiveServices', 'resolvedServices', { title: 'Portraits', features: ['One hour'] }],
  ['LiveTestimonials', 'resolvedTestimonials', { clientName: 'Sam' }],
  ['LiveBlog', 'resolvedPosts', { title: 'Spring' }],
  ['PortfolioGrid', 'resolvedPhotos', { title: 'A photo' }],
  ['AlbumGrid', 'resolvedAlbums', { title: 'Album' }],
] as const

describe('live blocks on a public page', () => {
  it('has a database reader for every block that loads content', () => {
    const loading = Object.entries(config.components).filter(([, b]) => b.resolveData).map(([name]) => name)
    const overHttp = loading.filter((name) => serverConfig.components[name].resolveData === config.components[name as keyof typeof config.components].resolveData)

    expect(loading.length).toBeGreaterThan(5)
    expect(overHttp).toEqual([])
  })

  it.each(live)('%s shows what is in the database', async (type, prop, row) => {
    expect((await resolved(type))[prop]).toEqual([expect.objectContaining(row)])
    expect(website).not.toHaveBeenCalled()
  })

  it.each(live)('%s fails the page rather than saving it empty', async (type) => {
    find.mockRejectedValue(new Error('database unavailable'))

    await expect(resolved(type)).rejects.toThrow('database unavailable')
  })

  it('shows a freebie sign-up when the guide link is set', async () => {
    findGlobal.mockResolvedValue({ freebieUrl: 'https://media.example/guide.pdf' })

    expect((await resolved('EmailSignup', { kind: 'freebie' })).resolvedFreebieReady).toBe(true)
  })

  it('fails the page rather than hiding the sign-up when the settings cannot be read', async () => {
    findGlobal.mockRejectedValue(new Error('database unavailable'))

    await expect(resolved('EmailSignup', { kind: 'freebie' })).rejects.toThrow('database unavailable')
    expect((await resolved('EmailSignup', { kind: 'newsletter' })).resolvedFreebieReady).toBe(true)
  })

  // A form with the usual date limits still works, so this one does not fail the page.
  it('keeps a form usable when the booking settings cannot be read', async () => {
    findGlobal.mockRejectedValue(new Error('database unavailable'))

    expect(await resolved('InquiryForm')).toMatchObject({ resolvedMinDate: expect.any(String), resolvedMaxDate: expect.any(String) })
  })

  // Someone writing from the Wedding or Portraits page should know she is away before they send.
  it.each(['InquiryForm', 'ContactFormBlock'])('shows her away message with the %s while she is away', async (type) => {
    const day = (offset: number) => new Date(Date.now() + offset * 86_400_000).toISOString()
    findGlobal.mockResolvedValue({ blockedRanges: [{ startDate: day(-3), endDate: day(3), customerMessage: 'Away until spring.' }] })

    const page = await resolveBlockData({ root: {}, content: [block(type, { kind: 'wedding' })] } as Data)

    expect(renderToStaticMarkup(createElement(Render, { config: serverConfig, data: page }))).toContain('Away until spring.')
  })

  it('fills a block placed inside a freeform section', async () => {
    const page = { root: {}, content: [block('FreeformSection', { elements: [block('ContactFormElement')] })] } as Data
    const out = await resolveBlockData(page)
    const [form] = (out.content[0].props as { elements: { props: Props }[] }).elements

    expect(form.props.resolvedMinDate).toEqual(expect.any(String))
    expect(website).not.toHaveBeenCalled()
  })
})
