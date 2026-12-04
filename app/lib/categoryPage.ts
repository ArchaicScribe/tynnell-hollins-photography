/**
 * The public page that shows a photo category. Categories without a page of their own (couples,
 * brands) have none, so the caller sends the visitor to the general portfolio. A new category page
 * needs a line here.
 */
const PAGES = new Map<unknown, { href: string; label: string }>([
  ['weddings', { href: '/wedding-photography', label: 'Weddings' }],
  ['portraits', { href: '/portraits', label: 'Portraits' }],
  // Family is a session on the Portraits page.
  ['families', { href: '/portraits', label: 'Portraits' }],
])

export function categoryPage(category: unknown): { href: string; label: string } | null {
  return PAGES.get(category) ?? null
}
