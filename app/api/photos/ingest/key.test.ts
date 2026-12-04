import { describe, it, expect, vi } from 'vitest'

// Ingest reads and then deletes whatever storage key it is given, so it accepts only the
// temporary keys the upload link route makes.

const send = vi.fn()
vi.mock('@aws-sdk/client-s3', () => ({
  S3Client: class { send = send },
  GetObjectCommand: class {},
  DeleteObjectCommand: class {},
}))
vi.mock('payload', () => ({ getPayload: async () => ({ auth: async () => ({ user: { id: 1 } }) }) }))
vi.mock('@payload-config', () => ({ default: {} }))
vi.mock('next/headers', () => ({ headers: async () => new Headers() }))

const { POST } = await import('./route')

const ingest = (key: unknown) =>
  POST(new Request('https://x.test/api/photos/ingest', { method: 'POST', body: JSON.stringify({ key, filename: 'a.jpg' }) }))

describe('POST /api/photos/ingest', () => {
  it('refuses any other key without touching storage', async () => {
    const others = [
      'temp/../files/guide.pdf',
      'temp/someone-elses-file.jpg',
      'temp/0f1e2d3c-4b5a-6978-8796-a5b4c3d2e1f0-1700000000000.html',
      'files/0f1e2d3c-4b5a-6978-8796-a5b4c3d2e1f0-1700000000000.jpg',
      42,
    ]
    for (const other of others) {
      expect.soft((await ingest(other)).status, String(other)).toBe(400)
    }
    expect(send).not.toHaveBeenCalled()
  })
})
