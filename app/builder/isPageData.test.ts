import { describe, it, expect } from 'vitest'
import { isPageData } from './isPageData'
import { getTemplateContent, templateOptions } from './templates'

// Saved page content is rendered straight to visitors. Content without the right outline makes
// that page throw, so it is refused when saved.

const block = { type: 'Text', props: { id: 'a' } }

describe('isPageData', () => {
  it.each(templateOptions.map((t) => t.value))('accepts the %s starter template', (key) => {
    expect(isPageData(getTemplateContent(key))).toBe(true)
  })

  it('accepts zones and a page with no root settings', () => {
    expect(isPageData({ content: [block], zones: { 'a:column': [block] } })).toBe(true)
  })

  it.each<[string, unknown]>([
    ['a list', []],
    ['nothing', null],
    ['no content list', { root: {} }],
    ['content that is not a list', { content: 'x' }],
    ['an empty block', { content: [null] }],
    ['a block with no type', { content: [{ props: {} }] }],
    ['a block with no settings', { content: [{ type: 'Text' }] }],
    ['a root that is text', { content: [], root: 'x' }],
    ['a zone that is not a list', { content: [], zones: { a: 'x' } }],
  ])('refuses %s', (_, value) => {
    expect(isPageData(value)).toBe(false)
  })
})
