import { describe, it, expect, vi } from 'vitest'

vi.mock('next/headers', () => ({ draftMode: async () => ({ isEnabled: false }) }))

import { pageRenderData } from './builderPreview'

// Every public builder page is prepared here.
describe('pageRenderData', () => {
  it('tells the bar about an opening photo', async () => {
    const data = await pageRenderData({ content: { content: [{ type: 'Hero', props: { id: 'h', imageUrl: '/a.jpg' } }], root: {} } })

    expect((data.content[0].props as { navHero?: boolean }).navHero).toBe(true)
  })

  it('returns an empty page when there is no content', async () => {
    expect((await pageRenderData({})).content).toEqual([])
  })
})
