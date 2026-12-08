import { describe, it, expect, vi } from 'vitest'
import type { Field, PayloadRequest } from 'payload'
import { FavoriteLists } from './FavoriteLists'
import { Galleries } from './Galleries'

describe('favorites lists', () => {
  it('are off for a gallery unless turned on', () => {
    const enabled = (Galleries.fields as Field[]).find((f) => 'name' in f && f.name === 'favoritesEnabled')

    expect(enabled).toMatchObject({ type: 'checkbox', defaultValue: false })
  })

  // Declared on the collection, not only in migrate-db.mjs: `next dev` syncs the database
  // to the collection config and would drop an index it does not know about.
  it('keep one list per client per gallery', () => {
    expect(FavoriteLists.indexes).toEqual([{ fields: ['gallery', 'clientEmail'], unique: true }])
  })

  // The database will not empty a list's gallery, so a gallery with lists could not be
  // deleted unless they go first.
  it('are deleted along with their gallery', async () => {
    const remove = vi.fn().mockResolvedValue({ docs: [] })
    const req = { payload: { delete: remove, findByID: async () => ({ id: 5 }) } } as unknown as PayloadRequest

    for (const hook of Galleries.hooks?.beforeDelete ?? []) {
      await hook({ id: 5, req } as unknown as Parameters<typeof hook>[0])
    }

    expect(remove).toHaveBeenCalledWith({ collection: 'favorite-lists', where: { gallery: { equals: 5 } }, req })
  })
})
