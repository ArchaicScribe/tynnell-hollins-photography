// Signs for real (made-up credentials, nothing is sent): the other tests replace the signer, so
// they cannot see which parts of the upload the signature pins down.
import { describe, it, expect, vi, beforeAll, afterAll } from 'vitest'

vi.mock('@/app/lib/builderAuth', () => ({ requireAdminUser: async () => ({ user: { id: 1, role: 'admin' } }) }))

const { POST } = await import('./route')

const env = { ...process.env }
beforeAll(() => {
  process.env.R2_ACCOUNT_ID = 'acct'
  process.env.R2_ACCESS_KEY_ID = 'fake'
  process.env.R2_SECRET_ACCESS_KEY = 'fake'
  process.env.R2_PUBLIC_URL = 'https://media.example'
})
afterAll(() => { process.env = { ...env } })

describe('freebie PDF upload link', () => {
  it('pins down both the file type and the size', async () => {
    const res = await POST(new Request('https://x.test', { method: 'POST', body: JSON.stringify({ filename: 'guide.pdf', size: 1234 }) }))
    const { uploadUrl } = await res.json()

    const signed = new URL(uploadUrl).searchParams.get('X-Amz-SignedHeaders')!.split(';')
    expect(signed).toEqual(expect.arrayContaining(['content-type', 'content-length']))
  })
})
