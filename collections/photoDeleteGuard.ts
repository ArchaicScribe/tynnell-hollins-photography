import { APIError, type CollectionBeforeDeleteHook, type PayloadRequest } from 'payload'

// Deleting a photo removes its files, so anything still showing it would break: a picture
// missing from a live page, or a client's gallery losing a photo. Gallery rows and homepage
// slides also cannot be left empty, so the database fails those with no reason given. Refuse
// first and say where the photo is.

type Ref = number | string | { id: number | string } | null | undefined
type Doc = Record<string, unknown>

const list = (names: string[]) => (names.length < 3 ? names.join(' and ') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`)

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

// Builder pages, blog bodies and some settings keep a photo as its address, not its number.
// This finds any of the photo's files anywhere inside such a value.
const addressFinder = (filenames: string[]) => {
  const names = filenames.flatMap((name) => [escape(name), escape(encodeURI(name))])
  const pattern = names.length ? new RegExp(`/(?:${names.join('|')})(?=$|[?#"'&)\\s\\\\])`) : null
  const shows = (value: unknown): boolean => {
    if (!pattern || !value) return false
    if (typeof value === 'string') return pattern.test(value)
    // "resolved..." is what a live section had loaded when the page was saved. The site reads
    // it afresh, so it is not a use of the photo, and she could not take it out by hand.
    return typeof value === 'object' && Object.entries(value).some(([key, inner]) => !key.startsWith('resolved') && shows(inner))
  }
  return shows
}

async function placesUsing(id: number | string, req: PayloadRequest): Promise<string[]> {
  const { payload } = req
  const all = async (collection: 'galleries' | 'posts' | 'testimonials' | 'pages') =>
    (await payload.find({ collection, depth: 0, pagination: false, req })).docs as unknown as Doc[]
  const global = async (slug: 'hero-slides' | 'about-page' | 'site-config' | 'site-design') =>
    (await payload.findGlobal({ slug, depth: 0, req })) as unknown as Doc

  const is = (ref: unknown) => {
    const value = ref as Ref
    return value != null && String(typeof value === 'object' ? value.id : value) === String(id)
  }
  const rows = (value: unknown) => (Array.isArray(value) ? (value as Doc[]) : [])

  const photo = (await payload.findByID({ collection: 'photos', id, depth: 0, req })) as unknown as {
    filename?: string | null
    sizes?: Record<string, { filename?: string | null } | null>
  }
  const shows = addressFinder(
    [photo.filename, ...Object.values(photo.sizes ?? {}).map((size) => size?.filename)].filter((name): name is string => Boolean(name)),
  )

  const places: string[] = []

  for (const gallery of await all('galleries')) {
    const name = `the gallery "${gallery.title}"`
    if (rows(gallery.photos).some((row) => is(row.photo))) places.push(name)
    else if (is(gallery.coverPhoto)) places.push(`the cover of ${name}`)
    else if (is(gallery.heroPhoto)) places.push(`the banner of ${name}`)
  }

  if (rows((await global('hero-slides')).slides).some((slide) => is(slide.image))) places.push('the homepage slideshow')

  const about = await global('about-page')
  if (is(about.headshot) || rows(about.values).some((value) => is(value.photo))) places.push('the About page')

  for (const post of await all('posts')) {
    const waiting = (post.draftEdits ?? {}) as Doc
    if (is(post.coverImage) || is(waiting.coverImage) || shows(post.body) || shows(waiting.body)) places.push(`the blog post "${post.title}"`)
  }

  for (const testimonial of await all('testimonials')) {
    if (is(testimonial.photo)) places.push(`the testimonial from ${testimonial.clientName}`)
  }

  if (shows((await global('site-config')).menuCards)) places.push('the menu cards in Site Settings')

  const design = await global('site-design')
  if (shows([design.logoUrl, design.faviconUrl, design.watermarkUrl])) places.push('the logo, tab icon or watermark in Design')

  // Named together and last: a photo is often on several pages.
  const pages = (await all('pages'))
    .filter((page) => shows(page.content) || shows(page.draftContent))
    .map((page) => `"${page.title}"`)
  if (pages.length) places.push(`the ${pages.length === 1 ? 'page' : 'pages'} ${list(pages)}`)

  return places
}

export const blockDeletingUsedPhoto: CollectionBeforeDeleteHook = async ({ id, req }) => {
  const places = await placesUsing(id, req)
  if (places.length === 0) return
  throw new APIError(`This photo is used in ${list(places)}. Take it out of there first, then delete it.`, 409, undefined, true)
}
