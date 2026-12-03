// @vitest-environment jsdom
import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { Children, isValidElement, type ReactElement, type ReactNode } from 'react'

// The landing page wears the same design settings as the rest of the site, so a
// change in /design or Site Settings shows on it too.
vi.mock('@/app/fonts/fonts', () => {
  const face = (name: string) => ({ variable: `font-${name}`, className: name, style: {} })
  return Object.fromEntries(
    ['tangerine', 'poppinsHeading', 'poppinsBody', 'abrilFatface', 'cormorant', 'barlow', 'jost', 'parisienne', 'birthstone'].map(
      (n) => [n, face(n)],
    ),
  )
})
vi.mock('@/app/lib/siteDesign', () => ({
  getSiteDesign: async () => ({ colorBg: '#E4E2D8', logoUrl: '' }),
  themeToCssVars: () => '--color-bg: #E4E2D8;',
}))
vi.mock('@/app/lib/siteConfig', () => ({ getSiteConfig: async () => ({ title: 'Jane Doe Photography' }) }))
vi.mock('./ComingSoonForm', () => ({ default: () => null }))

import Layout from './layout'
import Page from './page'

type El = ReactElement<{ children?: ReactNode; dangerouslySetInnerHTML?: { __html: string } }>
const childElements = (el: El) => Children.toArray(el.props.children).filter(isValidElement) as El[]

describe('the Coming Soon landing page', () => {
  it('writes the design settings into <head>', async () => {
    const html = (await Layout({ children: null })) as El
    const head = childElements(html).find((c) => c.type === 'head')
    const style = head && childElements(head).find((c) => c.type === 'style')

    expect(style?.props.dangerouslySetInnerHTML?.__html).toContain('--color-bg: #E4E2D8;')
  })

  it('names the business from Site Settings, set like the site wordmark', async () => {
    render(await Page())

    const heading = screen.getByRole('heading', { level: 1, name: 'Jane Doe Photography' })
    expect(Array.from(heading.children, (c) => c.textContent)).toEqual(['Jane Doe', 'Photography'])
  })
})
