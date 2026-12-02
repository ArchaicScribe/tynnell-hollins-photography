import { themeToCssVars, type SiteTheme } from '@/app/lib/siteTheme'

/**
 * The site's colours and fonts as CSS variables, for the page editor's canvas. The public site
 * puts these on `:root` (see app/(site)/layout.tsx); the editor puts them on Puck's preview box
 * only, so its own buttons and panels keep their dark look while the page being edited looks like
 * the live page.
 */
export function editorThemeCss(theme: SiteTheme): string {
  return `[data-puck-preview] {\n  ${themeToCssVars(theme)}\n}`
}
