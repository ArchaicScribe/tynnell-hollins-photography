// The signed upload link is made for real here (made-up credentials, nothing is sent), because
// what matters is which parts of the upload the signature actually pins down.
import { describe, it, expect, vi, beforeAll, afterAll } from 'vitest'

vi.mock('payload', () => ({ getPayload: async () => ({ auth: async () => ({ user: { id: 1 } }) }) }))
vi.mock('@payload-config', () => ({ default: {} }))
vi.mock('next/headers', () => ({ headers: async () => new Headers() }))

const { POST } = await import('./route')
const { isUploadKey } = await import('@/app/lib/uploadKey')

const env = { ...process.env }
beforeAll(() => {
  process.env.R2_ACCOUNT_ID = 'acct'
  process.env.R2_ACCESS_KEY_ID = 'fake'
  process.env.R2_SECRET_ACCESS_KEY = 'fake'
})
afterAll(() => { process.env = { ...env } })

const presign = async (body: unknown) =>
  (await POST(new Request('https://x.test/api/upload-presign', { method: 'POST', body: JSON.stringify(body) }))).json()

describe('POST /api/upload-presign', () => {
  it('signs the file type, so the link cannot store a web page', async () => {
    const { uploadUrl } = await presign({ filename: 'a.jpg', contentType: 'image/jpeg' })

    expect(new URL(uploadUrl).searchParams.get('X-Amz-SignedHeaders')!.split(';')).toContain('content-type')
  })

  it.each([
    ['page.html', 'image/jpeg', 'jpg'],
    ['drawing.svg', 'image/png', 'png'],
    ['no-extension', 'image/webp', 'webp'],
    ['anim.GIF', 'image/gif', 'gif'],
  ])('names the stored file after its type, not after %s', async (filename, contentType, ext) => {
    const { key } = await presign({ filename, contentType })

    expect(key.startsWith('temp/')).toBe(true)
    expect(key.split('.').slice(1)).toEqual([ext])
    expect(isUploadKey(key)).toBe(true)
  })
})
