import { describe, it, expect, vi } from 'vitest'
import { NextRequest } from 'next/server'
import bcrypt from 'bcryptjs'

process.env.PAYLOAD_SECRET = 'test-secret'

const find = vi.fn()
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }))
vi.mock('payload', async (original) => ({ ...(await original<typeof import('payload')>()), getPayload: async () => ({ find }) }))
vi.mock('@payload-config', () => ({ default: {} }))
vi.mock('@/app/lib/ratelimit', () => ({
  getClientIp: () => '127.0.0.1',
  safeLimit: async () => ({ success: true }),
  strictLimit: async () => ({ success: true }),
  galleryAuthRatelimit: {},
}))

import { Galleries } from './Galleries'
const { POST: signIn } = await import('@/app/api/gallery-auth/route')

// A password hash starts with "$2", and so can a password someone types. Taking that start
// alone as proof of a hash saved such a password as readable text.
const save = async (password: string, saved?: string) => {
  const data: { password: string } = { password }
  for (const hook of Galleries.hooks?.beforeChange ?? []) {
    await hook({ data, originalDoc: saved ? { password: saved } : undefined, operation: 'update', req: {} } as unknown as Parameters<typeof hook>[0])
  }
  return data.password
}

const open = async (stored: string, typed: string) => {
  find.mockResolvedValue({ docs: [{ slug: 'smith', isPasswordProtected: true, password: stored }] })
  const res = await signIn(
    new NextRequest('https://example.test/api/gallery-auth', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ slug: 'smith', password: typed }),
    }),
  )
  return res.status
}

describe('gallery passwords', () => {
  it('hashes a password that merely starts like a hash', async () => {
    const stored = await save('$2cool')

    expect(stored).not.toBe('$2cool')
    expect(await bcrypt.compare('$2cool', stored)).toBe(true)
  })

  it('leaves a real hash as it is', async () => {
    const hash = await bcrypt.hash('sunflower', 4)

    expect(await save(hash, 'something else')).toBe(hash)
  })

  // Saved before this was fixed, so it is still readable text in the database.
  it('still opens a gallery whose unhashed password starts like a hash', async () => {
    expect(await open('$2cool', '$2cool')).toBe(200)
    expect(await open('$2cool', 'wrong')).toBe(401)
  })

  it('opens a gallery with a hashed password', async () => {
    const hash = await bcrypt.hash('sunflower', 4)

    expect(await open(hash, 'sunflower')).toBe(200)
    expect(await open(hash, hash)).toBe(401)
  })
})
