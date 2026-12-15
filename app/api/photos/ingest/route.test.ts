import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { S3Client, GetObjectCommand, DeleteObjectCommand } from '@aws-sdk/client-s3'

const createMock = vi.fn()
vi.mock('payload', () => ({ getPayload: async () => ({ auth: async () => ({ user: { id: 1 } }), create: createMock }) }))
vi.mock('@payload-config', () => ({ default: {} }))
vi.mock('next/headers', () => ({ headers: async () => new Headers() }))

const { POST } = await import('./route')

const KEY = 'temp/0f1e2d3c-4b5a-6978-8796-a5b4c3d2e1f0-1700000000000.jpg'
const sent: unknown[] = []

beforeEach(() => {
  createMock.mockReset()
  sent.length = 0
  vi.spyOn(S3Client.prototype, 'send').mockImplementation(async (command: unknown) => {
    sent.push(command)
    if (command instanceof GetObjectCommand) return { Body: (async function* () { yield Buffer.from('jpeg') })() }
    return {}
  })
  vi.spyOn(console, 'log').mockImplementation(() => {})
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

afterEach(() => {
  vi.restoreAllMocks()
})

describe('an upload that fails to save', () => {
  // TYN-11: the temporary upload is the full-resolution file sitting in the public bucket.
  // A failed save (say, the private bucket is unreachable) must not leave it there.
  it('still removes the full-resolution file from the public bucket', async () => {
    createMock.mockRejectedValue(new Error('Could not store the full-resolution original'))

    const res = await POST(new Request('https://x.test/api/photos/ingest', { method: 'POST', body: JSON.stringify({ key: KEY, filename: 'first-dance.jpg' }) }))

    expect(res.status).toBe(500)
    const deleted = sent.find((command) => command instanceof DeleteObjectCommand)
    expect((deleted as DeleteObjectCommand | undefined)?.input).toMatchObject({ Key: KEY })
  })
})
