// Shared slugify for a Service's booking link (/book?package=<slug>). Was
// duplicated identically in services/page.tsx and book/BookClient.tsx; also
// used by the LiveServices builder block (app/builder/puck.config.tsx) so
// all three stay in sync without copy-pasting the regex a third time.
export function slugifyServiceTitle(title: string): string {
  return slugify(title)
}

// A web address part: lower case letters and numbers joined by single hyphens.
export function slugify(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
}

// Server rule for a stored web address. It ends up in links, redirects, emails and the sitemap,
// so nothing that could change what those mean. Hyphens at either end are allowed because the
// gallery editor saves while the address is still being typed.
export function validateSlug(value: unknown): true | string {
  if (typeof value === 'string' && /^[a-z0-9-]{1,200}$/.test(value)) return true
  return 'Use lowercase letters, numbers and hyphens only.'
}
