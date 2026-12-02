import { describe, it, expect, vi } from 'vitest'
import type { ReactElement } from 'react'

// The blog editor shows the real post, so it has to wear the live site's colours and fonts, not the
// old dark fallback values.

vi.mock('@/app/fonts/fonts', () => {
  const face = (name: string) => ({ variable: `font-${name}` })
  return Object.fromEntries(['tangerine', 'poppinsHeading', 'poppinsBody', 'abrilFatface', 'cormorant', 'barlow', 'jost', 'parisienne', 'birthstone'].map((n) => [n, face(n)]))
})
vi.mock('../(site)/styles/tokens.css', () => ({}))
vi.mock('@/app/lib/siteDesign', async () => {
  const theme = await import('@/app/lib/siteTheme')
  return {
    getSiteDesign: async () => ({ ...theme.DEFAULT_THEME, colorBg: '#E4E2D8', headingFont: 'cormorant' }),
    themeToCssVars: theme.themeToCssVars,
  }
})

const { default: BlogEditorLayout } = await import('./layout')

type El = ReactElement<{ className?: string; children?: unknown; dangerouslySetInnerHTML?: { __html: string } }>

describe('the blog editor layout', () => {
  it('sets the body font, so text with no font of its own is not shown in the browser default', async () => {
    const html = (await BlogEditorLayout({ children: null })) as El
    const body = ([] as El[]).concat(html.props.children as never)[1] as El & { props: { style?: { fontFamily?: string } } }

    expect(body.type).toBe('body')
    expect(body.props.style?.fontFamily).toBe('var(--font-body)')
  })

  it('defines every site font on the document', async () => {
    const html = (await BlogEditorLayout({ children: null })) as El
    const classes = (html.props.className ?? '').split(' ')

    for (const font of ['tangerine', 'poppinsHeading', 'poppinsBody', 'abrilFatface', 'cormorant', 'barlow', 'jost', 'parisienne', 'birthstone']) {
      expect(classes).toContain(`font-${font}`)
    }
  })

  it('puts the colours and fonts chosen in Design on the page', async () => {
    const html = (await BlogEditorLayout({ children: null })) as El
    const [head] = [].concat(html.props.children as never) as El[]
    const style = [].concat(head.props.children as never)[0] as El

    expect(head.type).toBe('head')
    expect(style.props.dangerouslySetInnerHTML?.__html).toContain('--color-bg: #E4E2D8;')
    expect(style.props.dangerouslySetInnerHTML?.__html).toContain(':root')
  })
})
