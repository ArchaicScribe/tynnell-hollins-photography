// Server only: fills the live blocks of a public builder page from the database.
//
// The loaders in puck.config.tsx are for the editor, which runs in the browser and asks the
// site over HTTP. The ones here fill the same props for public pages. A failed read is left
// to throw: Next then keeps the last good copy of the page instead of saving one with the
// section empty. A new block that loads data needs a loader here (a test checks).
import { resolveAllData } from '@measured/puck/rsc'
import type { Config, Data } from '@measured/puck'
import * as read from '@/app/lib/publicData'
import { config } from './puck.config'

type Loader = (data: { props: Record<string, unknown> }) => Promise<{ props: Record<string, unknown> }>

const bookingDates: Loader = async () => {
  const { minDate, maxDate } = await read.getBookingDateBounds()
  return { props: { resolvedMinDate: minDate, resolvedMaxDate: maxDate } }
}

// A form shown to visitors also carries her away message, when there is one.
const publicForm: Loader = async (data) => {
  const [dates, resolvedAwayNotice] = await Promise.all([bookingDates(data), read.getAwayNotice()])
  return { props: { ...dates.props, resolvedAwayNotice } }
}

const LOADERS: Record<string, Loader> = {
  EmailSignup: async ({ props }) => ({
    props: { resolvedFreebieReady: props.kind !== 'freebie' || (await read.isFreebieReady()) },
  }),
  LiveServices: async () => ({ props: { resolvedServices: await read.getPublicServices() } }),
  LiveTestimonials: async () => ({ props: { resolvedTestimonials: await read.getPublicTestimonials() } }),
  PortfolioGrid: async ({ props }) => ({
    props: { resolvedPhotos: await read.getPortfolioPhotos(props.category ?? 'portraits') },
  }),
  AlbumGrid: async ({ props }) => ({
    props: { resolvedAlbums: await read.getPublicAlbums(props.category ?? 'weddings') },
  }),
  LiveBlog: async () => {
    const { posts, categories } = await read.getPublicPosts()
    return { props: { resolvedPosts: posts, resolvedCategories: categories } }
  },
  ContactFormBlock: publicForm,
  InquiryForm: publicForm,
  ContactFormElement: bookingDates,
}

export const serverConfig = {
  ...config,
  components: Object.fromEntries(
    Object.entries(config.components).map(([name, block]) => [
      name,
      LOADERS[name] ? { ...block, resolveData: LOADERS[name] } : block,
    ]),
  ),
} as Config

export function resolveBlockData(data: Data): Promise<Data> {
  return resolveAllData(data, serverConfig) as Promise<Data>
}

// For a page that already says she is away at the top, so its form does not say it again.
export function withoutAwayNotice(data: Data): Data {
  return { ...data, content: data.content.map((block) => ({ ...block, props: { ...block.props, resolvedAwayNotice: null } })) }
}
