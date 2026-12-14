// Before launch, the screen a client's gallery link opens. The website stays hidden.
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { isValidElement, type ReactElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

process.env.PAYLOAD_SECRET = 'test-secret'

const find = vi.fn()
const cookie = vi.hoisted(() => ({ jar: {} as Record<string, string> }))
vi.mock('payload', () => ({ getPayload: async () => ({ find }) }))
vi.mock('@payload-config', () => ({ default: {} }))
vi.mock('next/headers', () => ({ cookies: async () => ({ get: (name: string) => (cookie.jar[name] ? { value: cookie.jar[name] } : undefined) }) }))
vi.mock('next/navigation', async (original) => ({
  ...(await original<typeof import('next/navigation')>()),
  useRouter: () => ({ refresh: () => {} }),
  redirect: (to: string) => {
    throw new Error(`sent to ${to}`)
  },
}))
vi.mock('@/app/lib/siteConfig', () => ({ getSiteConfig: async () => ({ title: 'Rowan Lee Photography', email: 'hi@rowanlee.test' }) }))

const { default: PrivateGalleryPage } = await import('./page')
const { makeGalleryToken } = await import('@/app/lib/galleryAccess')

const gallery = (extra: Record<string, unknown>) => ({
  slug: 'chemo',
  title: 'The Smith Family',
  category: 'family',
  status: 'published',
  isPasswordProtected: true,
  password: 'stored-hash',
  coverPhoto: { url: 'https://media.example/private-cover.jpg' },
  photos: [{ photo: { id: 1, url: 'https://media.example/private-photo.jpg' } }],
  ...extra,
})

const open = async (extra: Record<string, unknown> | null) => {
  find.mockResolvedValue({ docs: extra ? [gallery(extra)] : [] })
  const page = await PrivateGalleryPage({ params: Promise.resolve({ slug: 'chemo' }) })
  if (!isValidElement(page)) throw new Error('nothing shown')
  return renderToStaticMarkup(page as ReactElement)
}
const enterPassword = () => {
  cookie.jar.gauth_chemo = makeGalleryToken('chemo', 'stored-hash')
}
// A link to any page of the website would only show the client the coming soon page.
const INTO_THE_SITE = /href="\//

beforeEach(() => {
  find.mockReset()
  cookie.jar = {}
})

describe('a client opening their gallery before launch', () => {
  it('is asked for the password and can write to the studio, with no way into the website', async () => {
    const shown = await open({})

    expect(shown).toContain('type="password"')
    expect(shown).toContain('mailto:hi@rowanlee.test')
    expect(shown).not.toMatch(/Smith|private-cover|private-photo/i)
    expect(shown).not.toMatch(INTO_THE_SITE)
  })

  it('sees their photos after entering it, with an email address instead of links into the website', async () => {
    enterPassword()

    const shown = await open({})

    expect(shown).toContain('private-photo')
    expect(shown).toContain('mailto:hi@rowanlee.test')
    expect(shown).not.toMatch(INTO_THE_SITE)
  })

  it('is told when the gallery has expired, and how to reach the studio', async () => {
    enterPassword()

    const shown = await open({ expiresAt: '2020-01-01T00:00:00.000Z' })

    expect(shown).toContain('Gallery Expired')
    expect(shown).toContain('mailto:hi@rowanlee.test')
    expect(shown).not.toMatch(/private-photo/)
    expect(shown).not.toMatch(INTO_THE_SITE)
  })
})

describe('any other gallery address before launch', () => {
  it.each([
    ['a public gallery', { isPasswordProtected: false, password: null }],
    ['an expired public gallery', { isPasswordProtected: false, expiresAt: '2020-01-01T00:00:00.000Z' }],
    ['a draft', { status: 'draft' }],
    ['no gallery at all', null],
  ])('shows the coming soon page for %s', async (_, extra) => {
    await expect(open(extra)).rejects.toThrow('sent to /')
  })
})
