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

const ask = (body: unknown) =>
  POST(new Request('https://x.test/api/upload-presign', { method: 'POST', body: JSON.stringify(body) }))
const presign = async (body: object) => (await ask({ size: 1000, ...body })).json()
const signedHeaders = (uploadUrl: string) => new URL(uploadUrl).searchParams.get('X-Amz-SignedHeaders')!.split(';')

describe('POST /api/upload-presign', () => {
  it('signs the file type, so the link cannot store a web page', async () => {
    const { uploadUrl } = await presign({ filename: 'a.jpg', contentType: 'image/jpeg' })

    expect(signedHeaders(uploadUrl)).toContain('content-type')
  })

  it('signs the size, so the link cannot store a bigger file than was declared', async () => {
    const { uploadUrl } = await presign({ filename: 'a.jpg', contentType: 'image/jpeg' })

    expect(signedHeaders(uploadUrl)).toContain('content-length')
  })

  it('makes no link for a file over 200 MB', async () => {
    const res = await ask({ filename: 'a.jpg', contentType: 'image/jpeg', size: 200 * 1024 * 1024 + 1 })

    expect(res.status).toBe(413)
    expect(await res.json()).not.toHaveProperty('uploadUrl')
  })

  // A link made without a size would take a file of any size.
  it('makes no link when the size is left out', async () => {
    const res = await ask({ filename: 'a.jpg', contentType: 'image/jpeg' })

    expect(res.status).toBe(400)
    expect(await res.json()).not.toHaveProperty('uploadUrl')
  })

  it('names the stored file after its type, not after the name it was sent with', async () => {
    const { key } = await presign({ filename: 'page.html', contentType: 'image/jpeg' })

    expect(key.startsWith('temp/')).toBe(true)
    expect(key.split('.').slice(1)).toEqual(['jpg'])
    // The ingest step accepts only keys of this shape.
    expect(isUploadKey(key)).toBe(true)
  })
})
