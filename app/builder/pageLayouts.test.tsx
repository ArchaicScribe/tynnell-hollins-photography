// @vitest-environment jsdom
import { describe, it, expect } from 'vitest'
import { render } from '@testing-library/react'
import type { ReactElement } from 'react'
import type { Data } from '@measured/puck'
import { LAYOUTS, assertCanCreate, assertCanDraft } from './pageLayouts'
import { buildHome, BLANK_HOME_WORDS } from './homeLayout'
import { config } from './puck.config'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const components = config.components as Record<string, any>

// Every ready-made page, as it is before she has typed anything.
const blankPages = Object.entries<(current?: unknown) => Data>({ ...LAYOUTS, home: () => buildHome(BLANK_HOME_WORDS) })

describe.each(blankPages)('blank layout for %s', (_slug, build) => {
  const data = build(undefined)

  it('gives every block an id of its own', () => {
    const ids = data.content.map((b) => (b.props as { id: string }).id)

    expect(new Set(ids).size).toBe(ids.length)
  })

  it('shows a visitor no words at all until she fills something in', () => {
    const text = data.content
      .filter((b) => b.type !== 'InquiryForm')
      .map((b) => {
        const block = components[b.type]
        const { container } = render(block.render({ ...block.defaultProps, ...b.props, puck: {} }) as ReactElement)
        return container.textContent
      })
      .join('')

    expect(text).toBe('')
  })
})

// The inquiry form's kind decides which questions the visitor is asked.
describe('the inquiry forms in the layouts', () => {
  it.each([
    ['wedding-photography', 'wedding'],
    ['portraits', 'portrait'],
    ['contact', 'choice'],
  ])('%s asks the %s questions', (slug, kind) => {
    const form = LAYOUTS[slug](undefined).content.find((b) => b.type === 'InquiryForm')

    expect((form?.props as { kind?: string } | undefined)?.kind).toBe(kind)
  })
})

// Guards for the script that writes pages: it must never write over her work.
describe('writing a layout to the database', () => {
  it('creates only a page that has a layout and does not exist yet', () => {
    expect(() => assertCanCreate(['about', 'contact'], 'wedding-photography')).not.toThrow()
    expect(() => assertCanCreate(['about', 'wedding-photography'], 'wedding-photography')).toThrow(/already/)
    expect(() => assertCanCreate([], 'nope')).toThrow(/no layout/)
  })

  it('never writes over a saved draft', () => {
    const row = { id: 7, slug: 'wedding-photography', draft_content: null as unknown }
    const saved = { ...row, draft_content: { content: [], root: {} } }

    expect(() => assertCanDraft(row, false)).not.toThrow()
    expect(() => assertCanDraft(saved, false)).toThrow(/draft/)
    expect(() => assertCanDraft(saved, true)).not.toThrow()
    expect(() => assertCanDraft({ ...row, slug: 'nope' }, true)).toThrow(/no layout/)
  })
})
