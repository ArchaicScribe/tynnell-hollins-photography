import { describe, it, expect, vi } from 'vitest'
import { Children, isValidElement, type ReactElement, type ReactNode } from 'react'

// The layout's data loaders and heavy children are stubbed so the test sees
// only the document shell the layout itself returns.
vi.mock('@/app/fonts/fonts', () => {
  const face = (name: string) => ({ variable: `font-${name}`, className: name, style: {} })
  return Object.fromEntries(
    ['tangerine', 'poppinsHeading', 'poppinsBody', 'abrilFatface', 'cormorant', 'barlow', 'jost', 'parisienne', 'birthstone'].map(
      (n) => [n, face(n)],
    ),
  )
})
vi.mock('@/app/lib/nav', () => ({ getBuilderNavLinks: async () => [] }))
vi.mock('@/app/lib/siteDesign', () => ({
  getSiteDesign: async () => ({ animationsEnabled: true, logoUrl: null, colorBg: '#E4E2D8' }),
  themeToCssVars: () => '--color-bg: #E4E2D8;',
}))
vi.mock('@/app/lib/siteConfig', () => ({ getSiteConfig: async () => ({ title: 'Studio', menuCards: [] }) }))
vi.mock('../components/Navbar/Navbar', () => ({ default: () => null }))
vi.mock('../components/Footer/Footer', () => ({ default: () => null }))
vi.mock('../components/DesignPreviewBridge', () => ({ DesignPreviewBridge: () => null }))
vi.mock('@vercel/analytics/next', () => ({ Analytics: () => null }))
vi.mock('@vercel/speed-insights/next', () => ({ SpeedInsights: () => null }))

import RootLayout, { generateMetadata } from './layout'

describe('app/(site)/layout.tsx search metadata', () => {
  // "./" resolves to each page's own address, on the www host the site answers on.
  it('gives every page a canonical address of its own on www', async () => {
    const meta = await generateMetadata()

    expect(meta.alternates?.canonical).toBe('./')
    expect(String(meta.metadataBase)).toBe('https://www.tynnellhollinsphotography.com/')
  })
})

type El = ReactElement<{ children?: ReactNode; dangerouslySetInnerHTML?: { __html: string } }>
const childElements = (el: El) => Children.toArray(el.props.children).filter(isValidElement) as El[]

describe('app/(site)/layout.tsx document shell', () => {
  // A <style> placed directly in <html> is invalid HTML: the browser's parser
  // moves it into <head>, so the DOM React hydrates no longer matches what it
  // rendered (React: "<style> cannot be a child of <html>. This will cause a
  // hydration error.").
  // A <style> directly in <html> is moved by the browser, and the page then fails to hydrate.
  it('puts the theme from Design in a <style> inside <head>, with only head and body in <html>', async () => {
    const html = (await RootLayout({ children: null })) as El
    expect(html.type).toBe('html')
    expect(childElements(html).map((c) => c.type)).toEqual(['head', 'body'])
    const head = childElements(html).find((c) => c.type === 'head') as El
    const style = childElements(head).find((c) => c.type === 'style')
    expect(style?.props.dangerouslySetInnerHTML?.__html).toContain('--color-bg: #E4E2D8;')
  })
})
