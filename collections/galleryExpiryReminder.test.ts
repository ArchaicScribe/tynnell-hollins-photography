import { describe, it, expect, vi } from 'vitest'

vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }))
vi.mock('@payload-config', () => ({ default: {} }))

import { Galleries } from './Galleries'

type Fields = Record<string, unknown>

// What the database holds after the "about to expire" email has gone out.
const reminded = {
  expiresAt: '2026-12-20T00:00:00.000Z',
  clientEmail: 'sam@example.com',
  expiryReminderSent: true,
}

const save = async (changes: Fields) => {
  const data: Fields = { ...changes }
  for (const hook of Galleries.hooks?.beforeChange ?? []) {
    await hook({ data, originalDoc: reminded, operation: 'update', req: {} } as unknown as Parameters<typeof hook>[0])
  }
  return data
}

describe('gallery expiry reminder', () => {
  // The editor sends the date and the client's address back with every save.
  it('is not sent again when she saves without changing the date or the client', async () => {
    const data = await save({ title: 'Renamed', expiresAt: '2026-12-20', clientEmail: 'sam@example.com' })

    expect(data).not.toHaveProperty('expiryReminderSent')
  })

  it.each([{ expiresAt: '2027-01-05' }, { expiresAt: null }, { clientEmail: 'alex@example.com' }])(
    'is sent again after %o',
    async (change) => {
      expect((await save(change)).expiryReminderSent).toBe(false)
    },
  )
})
