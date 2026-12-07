// What the page editor opens with. Opening the live version over a saved draft would lose the
// draft at the next save.
import { describe, it, expect, vi } from 'vitest'
import type { ReactElement } from 'react'

let page: Record<string, unknown>
vi.mock('payload', () => ({
  getPayload: async () => ({ auth: async () => ({ user: { id: 1 } }), find: async () => ({ docs: [page] }) }),
}))
vi.mock('@payload-config', () => ({ default: {} }))
vi.mock('next/headers', () => ({ headers: async () => new Headers() }))
vi.mock('@/app/lib/siteDesign', () => ({ getSiteDesign: async () => ({}) }))
vi.mock('../editorTheme', () => ({ editorThemeCss: () => '' }))
vi.mock('./EditorLoader', () => ({ EditorLoader: () => null }))

const { default: EditPage } = await import('./page')

const words = (text: string) => ({ content: [{ type: 'Text', props: { id: 't', text } }], root: {} })
const open = async () => {
  const element = (await EditPage({ params: Promise.resolve({ slug: 'minis' }) })) as ReactElement<{ initialData: unknown }>
  return element.props.initialData
}

describe('opening a page in the editor', () => {
  it('opens the saved draft when there is one, and the live page when there is not', async () => {
    page = { title: 'Minis', published: true, content: words('live'), draftContent: words('draft') }
    expect(await open()).toEqual(words('draft'))

    page = { title: 'Minis', published: true, content: words('live'), draftContent: null }
    expect(await open()).toEqual(words('live'))
  })
})
