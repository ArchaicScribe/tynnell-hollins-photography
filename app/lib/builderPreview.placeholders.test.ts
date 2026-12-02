import { describe, it, expect, vi, beforeEach } from 'vitest'

const preview = vi.hoisted(() => ({ on: false }))
vi.mock('next/headers', () => ({ draftMode: async () => ({ isEnabled: preview.on }), headers: async () => new Headers() }))
vi.mock('payload', () => ({ getPayload: async () => ({ auth: async () => ({ user: { id: 1 } }) }) }))
vi.mock('@payload-config', () => ({ default: {} }))

import { pageRenderData } from './builderPreview'

// Launch guard: the inner pages were published with "[Placeholder]" words so they could be
// reviewed before the real copy existed. A visitor must never see that text.
const block = (type: string, props: Record<string, unknown>) => ({ type, props: { id: type, ...props } })
const page = (content: unknown[], extra: Record<string, unknown> = {}) => ({ title: 'Contact', content: { content, root: {}, ...extra } })
const propsOf = async (input: ReturnType<typeof page>, i = 0) => (await pageRenderData(input)).content[i].props as Record<string, unknown>

describe('pageRenderData placeholder guard', () => {
  beforeEach(() => {
    preview.on = false
  })

  it('blanks placeholder text and keeps real words and links', async () => {
    const props = await propsOf(page([block('CTA', { heading: '[Placeholder] Ready?', subtext: 'Real words.', buttonHref: '/contact' })]))

    expect(props).toMatchObject({ heading: '', subtext: 'Real words.', buttonHref: '/contact' })
  })

  it('keeps her lines in a list that still has placeholder lines in it', async () => {
    const props = await propsOf(page([block('FeatureColumns', { columns: [{ title: 'Before', lines: 'A planning call\n[Placeholder] Second item' }] })]))

    expect(props.columns).toEqual([{ title: 'Before', lines: 'A planning call' }])
  })

  it('drops a list item that was nothing but placeholder, so no blank row is left', async () => {
    const props = await propsOf(page([block('Accordion', {
      items: [{ title: 'Do you travel?', body: 'Yes.' }, { title: '[Placeholder] A question', body: '[Placeholder] An answer.' }],
    })]))

    expect(props.items).toEqual([{ title: 'Do you travel?', body: 'Yes.' }])
  })

  it('shows the page name where the top headline is still a placeholder', async () => {
    expect((await propsOf(page([block('Hero', { heading: '[Placeholder] Get in touch' })]))).heading).toBe('Contact')
  })

  it('leaves a top headline that was simply left blank', async () => {
    expect((await propsOf(page([block('Hero', { heading: '' })]))).heading).toBe('')
  })

  it('reaches blocks nested in zones', async () => {
    const data = await pageRenderData(page([], { zones: { 'a:b': [block('Statement', { text: '[Placeholder] A line.' })] } }))

    expect((data.zones?.['a:b'][0].props as { text?: string }).text).toBe('')
  })

  it('shows the placeholders in preview, where she is editing', async () => {
    preview.on = true

    expect((await propsOf(page([block('Hero', { heading: '[Placeholder] Get in touch' })]))).heading).toBe('[Placeholder] Get in touch')
  })
})
