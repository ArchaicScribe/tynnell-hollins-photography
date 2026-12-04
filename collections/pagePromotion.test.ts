import { describe, it, expect } from 'vitest'
import { Pages } from './Pages'

type Page = { id: number; title: string; promotedRoute?: string }

describe('replacing a real page of the site with one she built', () => {
  it('lets only one page replace it, and names the page that already does', async () => {
    const pages: Page[] = [
      { id: 1, title: 'Home', promotedRoute: 'about' },
      { id: 2, title: 'Minis' },
    ]
    const payload = {
      find: async ({ where }: { where: { promotedRoute: { equals: string } } }) => ({
        docs: pages.filter((page) => page.promotedRoute === where.promotedRoute.equals),
      }),
    }
    const guard = Pages.hooks!.beforeChange![0]
    const claim = (originalDoc: Page) => guard({ data: { promotedRoute: 'about' }, originalDoc, req: { payload } } as never)

    await expect(claim(pages[1])).rejects.toThrow('"Home" is already promoted to /about')
    await expect(claim(pages[0])).resolves.toBeTruthy()
  })
})
