import { describe, it, expect } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import type { ReactElement } from 'react'
import { config } from './puck.config'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const cta = (config.components as Record<string, any>).CTA

describe('Tall section spacing', () => {
  // A background photo in an ordinary section is a short strip that cuts faces off.
  it('can be chosen, and gives the photo much more room than Spacious', () => {
    const html = renderToStaticMarkup(cta.render({ ...cta.defaultProps, heading: 'Say hello', spacing: 'tall', puck: {} }) as ReactElement)

    expect(cta.fields.spacing.options.map((o: { value: string }) => o.value)).toContain('tall')
    expect(html).toContain('padding:clamp(7rem, 18.5vw, 15rem)')
  })
})
