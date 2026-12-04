import { describe, it, expect } from 'vitest'
import type { CollectionBeforeValidateHook } from 'payload'
import { Photos } from './Photos'
import { fileNameForSearch } from '@/app/lib/photoFileName'

// Payload renames a second upload of the same name to "name-1.jpg". The Favorites tab copies file
// names for a Lightroom search, so it needs the name Tynnell exported.

type HookArgs = Parameters<CollectionBeforeValidateHook>[0]

async function save(operation: 'create' | 'update', filename: string, uploaded: string) {
  let data: Record<string, unknown> = { filename }
  for (const hook of Photos.hooks?.beforeValidate ?? []) {
    data = ((await hook({ data, operation, req: { file: { name: uploaded } } } as unknown as HookArgs)) as Record<string, unknown>) ?? data
  }
  return data
}

describe('the file name Tynnell searches for', () => {
  it('is the one she uploaded, not the stored name with a number added', async () => {
    expect(fileNameForSearch(await save('create', 'smith-1.jpg', 'smith.jpg'))).toBe('smith.jpg')
  })

  // Rebuilding a photo's sizes sends the stored name back in as the file.
  it('is not replaced when the photo is saved again', async () => {
    expect(await save('update', 'smith-1.jpg', 'smith-1.jpg')).not.toHaveProperty('originalFilename')
  })

  it('falls back to the stored name for photos uploaded before it was kept', () => {
    expect(fileNameForSearch({ originalFilename: null, filename: 'smith-1.jpg' })).toBe('smith-1.jpg')
  })
})
