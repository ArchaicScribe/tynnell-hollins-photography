import { describe, it, expect } from 'vitest'
import type { Data } from '@measured/puck'
import { editorSnapshot } from './editorSnapshot'

const same = (a: Data, b: Data) => editorSnapshot(a) === editorSnapshot(b)

const saved: Data = {
  root: { props: { title: 'Home' } },
  content: [
    { type: 'Text', props: { id: 't1', text: 'Hello' } },
    { type: 'PortfolioGrid', props: { id: 'g1', category: 'all' } },
  ],
}

// This decides whether the editor says there are unsaved changes.
describe('editorSnapshot', () => {
  it('does not call it a change when the editor only reloads or tidies the page', () => {
    // Live data filled into resolved* props, at the top, nested, and in legacy zones.
    const page = (inner: Record<string, unknown>): Data => ({
      root: { props: {} },
      content: [{ type: 'FreeformSection', props: { id: 'f1', items: [{ type: 'LiveServices', props: { id: 's1', ...inner } }] } }, { type: 'PortfolioGrid', props: { id: 'g1', ...inner } }],
      zones: { 'a:b': [{ type: 'LiveBlog', props: { id: 'b1', ...inner } }] },
    })
    expect(same(page({}), page({ resolvedPosts: [{ id: 9 }] }))).toBe(true)
    // Puck rewrites the root and may list props in another order.
    expect(same({ root: {}, content: [] }, { root: { props: {} }, content: [] })).toBe(true)
    expect(same({ root: { title: 'Home' } as Data['root'], content: [] }, { root: { props: { title: 'Home' } }, content: [] })).toBe(true)
    expect(same(saved, { ...saved, content: [{ type: 'Text', props: { text: 'Hello', id: 't1' } }, saved.content[1]] })).toBe(true)
  })

  it('reports every real change', () => {
    const changes: [string, Data][] = [
      ['edited words', { ...saved, content: [{ type: 'Text', props: { id: 't1', text: 'Hello there' } }, saved.content[1]] }],
      ['edited page setting', { ...saved, root: { props: { title: 'Welcome' } } }],
      ['added block', { ...saved, content: [...saved.content, { type: 'Spacer', props: { id: 'sp' } }] }],
      ['reordered blocks', { ...saved, content: [saved.content[1], saved.content[0]] }],
    ]
    for (const [name, changed] of changes) expect.soft(same(saved, changed), name).toBe(false)
  })
})
