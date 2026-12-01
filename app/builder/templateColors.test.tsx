// @vitest-environment jsdom
import { describe, it, expect } from 'vitest'
import { templateOptions, getTemplateContent } from './templates'
import { config } from './puck.config'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const components = config.components as Record<string, any>

// A starter template filled in a fixed near-black (#131313) behind some sections. That is not
// one of the Background choices, so the editor showed no choice picked, and on the Rising Roots
// theme (dark words on a pale ground) the words sat dark on black. Every background a template
// sets has to be one the section's own Background menu offers, so it follows /design.
describe.each(templateOptions.map((t) => t.value))('the %s template backgrounds', (key) => {
  const blocks = getTemplateContent(key).content as Array<{ type: string; props: Record<string, unknown> }>

  it('are all choices from the section\'s own Background menu', () => {
    for (const block of blocks) {
      const menu = components[block.type]?.fields?.background?.options as Array<{ value: string }> | undefined
      const set = block.props.background
      if (!menu || typeof set !== 'string') continue
      expect(menu.map((o) => o.value), `${block.type} ${String(block.props.id)}`).toContain(set)
    }
  })

  it('never use a fixed colour', () => {
    for (const block of blocks) {
      expect(String(block.props.background ?? ''), `${block.type} ${String(block.props.id)}`).not.toMatch(/^#[0-9a-f]{3,8}$/i)
    }
  })
})

describe('the closing call to action in the starter pages', () => {
  it.each(['landing', 'about', 'gallery', 'freeform'] as const)('is a theme band in the %s template, like the Rising Roots pages', (key) => {
    const cta = (getTemplateContent(key).content as Array<{ type: string; props: Record<string, unknown> }>).find((b) => b.type === 'CTA')

    expect(cta?.props.background).toBe('var(--color-btn-hover, #2E2A19)')
  })
})
