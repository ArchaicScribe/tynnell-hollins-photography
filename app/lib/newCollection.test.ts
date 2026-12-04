import { describe, it, expect } from 'vitest'
import { buildCreateCollectionBody } from './newCollection'

// The body the Create New Collection page sends to POST /api/galleries.
describe('a new collection', () => {
  it('is sent with its name, category and the event date as typed', () => {
    expect(buildCreateCollectionBody({ title: '  Smith Wedding ', category: 'weddings', eventDate: '2026-06-14' })).toEqual({
      title: 'Smith Wedding',
      category: 'weddings',
      eventDate: '2026-06-14',
    })
  })

  // Gallery Presets apply only to what the request leaves out, so a status here would override them.
  it('sends nothing she did not choose, so her presets decide the rest', () => {
    const body = buildCreateCollectionBody({ title: 'Smith Wedding', category: 'weddings', eventDate: '' })

    expect(Object.keys(body).sort()).toEqual(['category', 'title'])
  })
})
