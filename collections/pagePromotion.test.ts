import { describe, it, expect } from 'vitest'
import { Pages } from './Pages'

type Page = { id: number; title: string; published: boolean; promotedRoute?: string | null }

describe('replacing a real page of the site with one she built', () => {
  // It used to be refused with "un-promote the other page first", which no screen could do.
  it('moves the address to the new page and takes the old one offline', async () => {
    const pages: Page[] = [
      { id: 1, title: 'Old about', published: true, promotedRoute: 'about' },
      { id: 2, title: 'New about', published: true },
    ]
    const payload = {
      find: async ({ where }: { where: { promotedRoute: { equals: string } } }) => ({
        docs: pages.filter((page) => page.promotedRoute === where.promotedRoute.equals),
      }),
      update: async ({ id, data }: { id: number; data: Partial<Page> }) => Object.assign(pages.find((page) => page.id === id)!, data),
    }
    const claim = Pages.hooks!.beforeChange![0]

    await claim({ data: { promotedRoute: 'about' }, originalDoc: pages[1], req: { payload } } as never)

    expect(pages[0]).toMatchObject({ promotedRoute: null, published: false })
  })
})
