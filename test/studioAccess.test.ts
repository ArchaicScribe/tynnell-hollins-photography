import { describe, it, expect, vi, beforeEach } from 'vitest'
import { NextRequest } from 'next/server'

// Everything the studio can read or change, asked by someone who should not be able to. Only
// the database and outside services are faked: each route's own sign-in check is what runs.

const world = vi.hoisted(() => {
  const touched: string[] = []
  const record = (what: string) => async () => {
    touched.push(what)
    return { docs: [], id: 1 }
  }
  return { touched, record, user: null as null | { id: number; role: string } }
})

vi.mock('payload', async (original) => ({
  ...(await original<typeof import('payload')>()),
  getPayload: async () => ({
    auth: async () => ({ user: world.user }),
    find: world.record('find'),
    findByID: world.record('findByID'),
    findGlobal: world.record('findGlobal'),
    create: world.record('create'),
    update: world.record('update'),
    updateGlobal: world.record('updateGlobal'),
    delete: world.record('delete'),
    logger: { error: () => {} },
  }),
}))
vi.mock('@payload-config', () => ({ default: {} }))
vi.mock('next/headers', () => ({
  headers: async () => new Headers(),
  draftMode: async () => ({ isEnabled: false, enable: () => world.touched.push('preview switched on') }),
}))
vi.mock('next/cache', () => ({ revalidatePath: () => world.touched.push('page refreshed'), revalidateTag: () => {} }))
vi.mock('resend', () => ({ Resend: class { emails = { send: world.record('email sent') } } }))
vi.mock('stripe', () => ({ default: class { checkout = { sessions: { list: world.record('orders read') } } } }))
vi.mock('@aws-sdk/s3-request-presigner', () => ({ getSignedUrl: world.record('upload link made') }))

type Handler = (req: NextRequest, context: { params: Promise<{ id: string }> }) => Promise<Response>
type Route = [path: string, method: 'GET' | 'POST' | 'DELETE', load: () => Promise<unknown>]

const ADMIN_ONLY: Route[] = [
  ['admin/invite-user', 'POST', () => import('@/app/api/admin/invite-user/route')],
  ['admin/recent-orders', 'GET', () => import('@/app/api/admin/recent-orders/route')],
  ['design/save', 'POST', () => import('@/app/api/design/save/route')],
  ['email-templates/save', 'POST', () => import('@/app/api/email-templates/save/route')],
  ['freebie-pdf/presign', 'POST', () => import('@/app/api/freebie-pdf/presign/route')],
  ['gallery-presets/save', 'POST', () => import('@/app/api/gallery-presets/save/route')],
  ['site-settings/save', 'POST', () => import('@/app/api/site-settings/save/route')],
]

const ANY_SIGN_IN: Route[] = [
  ['admin/regenerate-photo-sizes', 'POST', () => import('@/app/api/admin/regenerate-photo-sizes/route')],
  ['blog-editor/create', 'POST', () => import('@/app/api/blog-editor/create/route')],
  ['blog-editor/save', 'POST', () => import('@/app/api/blog-editor/save/route')],
  ['builder-preview?slug=a', 'GET', () => import('@/app/api/builder-preview/route')],
  ['builder/delete', 'POST', () => import('@/app/api/builder/delete/route')],
  ['builder/duplicate', 'POST', () => import('@/app/api/builder/duplicate/route')],
  ['builder/rename', 'POST', () => import('@/app/api/builder/rename/route')],
  ['builder/reorder', 'POST', () => import('@/app/api/builder/reorder/route')],
  ['builder/save', 'POST', () => import('@/app/api/builder/save/route')],
  ['builder/settings', 'POST', () => import('@/app/api/builder/settings/route')],
  ['galleries/1/favorites', 'GET', () => import('@/app/api/galleries/[id]/favorites/route')],
  ['galleries/1/favorites?list=1', 'DELETE', () => import('@/app/api/galleries/[id]/favorites/route')],
  ['galleries/1/share', 'POST', () => import('@/app/api/galleries/[id]/share/route')],
  ['photos/ingest', 'POST', () => import('@/app/api/photos/ingest/route')],
  ['portfolio-albums?category=weddings', 'GET', () => import('@/app/api/portfolio-albums/route')],
  ['portfolio-photos?category=all', 'GET', () => import('@/app/api/portfolio-photos/route')],
  ['public-booking-dates', 'GET', () => import('@/app/api/public-booking-dates/route')],
  ['public-freebie-ready', 'GET', () => import('@/app/api/public-freebie-ready/route')],
  ['public-posts', 'GET', () => import('@/app/api/public-posts/route')],
  ['public-services', 'GET', () => import('@/app/api/public-services/route')],
  ['public-testimonials', 'GET', () => import('@/app/api/public-testimonials/route')],
  ['revalidate-gallery', 'POST', () => import('@/app/api/revalidate-gallery/route')],
  ['upload-presign', 'POST', () => import('@/app/api/upload-presign/route')],
]

async function ask([path, method, load]: Route): Promise<number> {
  const handler = ((await load()) as Record<string, Handler>)[method]
  const request = new NextRequest(`https://www.tynnellhollinsphotography.com/api/${path}`, {
    method,
    ...(method === 'POST' && {
      body: JSON.stringify({ id: 1, slug: 'a', name: 'Sam', email: 'sam@example.com', filename: 'a.jpg', contentType: 'image/jpeg' }),
    }),
  })
  return (await handler(request, { params: Promise.resolve({ id: '1' }) })).status
}

beforeEach(() => {
  world.touched.length = 0
  world.user = null
})

describe('studio routes', () => {
  it('turn away someone signed out, without reading or changing anything', async () => {
    for (const route of [...ADMIN_ONLY, ...ANY_SIGN_IN]) {
      expect.soft(await ask(route), `${route[1]} /api/${route[0]}`).toBe(401)
    }
    expect(world.touched).toEqual([])
  })

  // The two daily jobs send email. Only the scheduler knows their secret, and with none set
  // they must not run for anyone.
  it('run the daily jobs for nobody without the secret', async () => {
    const jobs = [() => import('@/app/api/cron/ooo-return-notify/route'), () => import('@/app/api/cron/gallery-expiry-notify/route')]
    const call = async (load: () => Promise<{ GET: (req: Request) => Promise<Response> }>, authorization: string) =>
      (await (await load()).GET(new Request('https://example.test/api/cron', { headers: { authorization } }))).status

    for (const job of jobs) {
      vi.stubEnv('CRON_SECRET', 'cron-secret')
      expect.soft(await call(job, 'Bearer guess')).toBe(401)
      vi.stubEnv('CRON_SECRET', '')
      expect.soft(await call(job, 'Bearer undefined')).toBe(500)
    }
    vi.unstubAllEnvs()
    expect(world.touched).toEqual([])
  })

  it('turn away an editor where only an admin may act', async () => {
    world.user = { id: 2, role: 'editor' }

    for (const route of ADMIN_ONLY) {
      expect.soft(await ask(route), `${route[1]} /api/${route[0]}`).toBe(403)
    }
    expect(world.touched).toEqual([])
  })
})

type Page = (props: { params: Promise<{ id: string; slug: string }>; searchParams: Promise<object> }) => Promise<unknown>
const SCREENS: [path: string, load: () => Promise<{ default: unknown }>][] = [
  ['/availability', () => import('@/app/availability/page')],
  ['/blog-editor', () => import('@/app/blog-editor/page')],
  ['/blog-editor/a', () => import('@/app/blog-editor/[slug]/page')],
  ['/builder', () => import('@/app/builder/page')],
  ['/builder/a', () => import('@/app/builder/[slug]/page')],
  ['/design', () => import('@/app/design/page')],
  ['/gallery-editor/1', () => import('@/app/gallery-editor/[id]/page')],
  ['/gallery-editor/new', () => import('@/app/gallery-editor/new/page')],
  ['/photo-library', () => import('@/app/photo-library/page')],
  ['/site-settings', () => import('@/app/site-settings/page')],
  ['/studio', () => import('@/app/studio/page')],
  ['/studio-manager', () => import('@/app/studio-manager/page')],
]

const ADMIN_SCREENS = ['/availability', '/design', '/site-settings']

const openScreen = async (load: () => Promise<{ default: unknown }>) =>
  ((await load()).default as Page)({ params: Promise.resolve({ id: '1', slug: 'a' }), searchParams: Promise.resolve({}) })
    .then(() => 'shown', (err: { digest?: string; message: string }) => err.digest ?? err.message)

describe('studio screens', () => {
  // Under Coming Soon and after launch alike, each screen has to check this itself: they show
  // client names, emails, drafts and takings.
  it('send someone signed out to the sign-in page, without reading anything', async () => {
    for (const [path, load] of SCREENS) {
      expect.soft(await openScreen(load), path).toContain(';/admin/login;')
    }
    expect(world.touched).toEqual([])
  })

  it('send an editor away from the admin screens, without reading anything', async () => {
    world.user = { id: 2, role: 'editor' }

    for (const [path, load] of SCREENS.filter(([path]) => ADMIN_SCREENS.includes(path))) {
      expect.soft(await openScreen(load), path).toContain(';/studio;')
    }
    expect(world.touched).toEqual([])
  })
})
