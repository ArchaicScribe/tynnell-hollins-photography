import { describe, it, expect, vi, beforeEach } from 'vitest'
import type { CollectionAfterOperationHook, CollectionBeforeChangeHook } from 'payload'
import { Photos } from './Photos'

// Every time Payload rebuilds a photo's sizes (an upload, or a crop or focal point edit) they come
// out at natural colour, unsharpened and unwatermarked. The collection finishes them itself, and
// only once: the colour treatment mutes again every time it runs.

const finishFiles = vi.fn()
vi.mock('@/app/lib/photoFinish', () => ({ finishPhotoSizes: (p: unknown) => finishFiles(p) }))
vi.mock('@/app/lib/r2', () => ({ r2Client: () => ({}), r2Bucket: () => 'bucket' }))

const updateOne = vi.fn()
type Req = { payloadUploadSizes?: Record<string, unknown>; context: Record<string, unknown>; payload: unknown }
const request = (rebuilt: boolean): Req => ({ payloadUploadSizes: rebuilt ? { card: Buffer.from('c') } : {}, context: {}, payload: { db: { updateOne } } })
const doc = { id: 7, filename: 'DSC1.jpg', mimeType: 'image/jpeg', sizes: { card: { filename: 'DSC1-1200x900.jpg' } } }

// One save, the way Payload runs it: the collection's hooks before the change and after the operation.
async function save(req: Req, operation = 'create', data: Record<string, unknown> = {}) {
  let saved = data
  for (const hook of Photos.hooks!.beforeChange as CollectionBeforeChangeHook[]) {
    saved = ((await hook({ data: saved, req, operation, context: req.context } as never)) as Record<string, unknown>) ?? saved
  }
  await finish(req, operation)
  return saved
}
async function finish(req: Req, operation: string) {
  for (const hook of Photos.hooks!.afterOperation as CollectionAfterOperationHook[]) {
    await hook({ operation, req, result: doc } as never)
  }
}
const marker = () => updateOne.mock.calls.map(([args]) => args.data.finishSignature)

beforeEach(() => {
  finishFiles.mockReset().mockResolvedValue('current look')
  updateOne.mockReset().mockResolvedValue(undefined)
})

describe('saving a photo', () => {
  it.each(['create', 'updateByID'])('finishes the sizes a %s rebuilt and records the look they got', async (operation) => {
    const saved = await save(request(true), operation, { finishSignature: 'old look' })

    // The old marker goes at once: until finishing succeeds the files are at natural colour.
    expect(saved.finishSignature).toBeNull()
    // `main` is the public display copy, which has to be watermarked along with the sizes.
    expect(finishFiles).toHaveBeenCalledWith(
      expect.objectContaining({ bucket: 'bucket', sizes: doc.sizes, main: { filename: 'DSC1.jpg', mimeType: 'image/jpeg' } }),
    )
    expect(marker()).toEqual(['current look'])
  })

  it('leaves the files and the marker alone when only the title or a switch changed', async () => {
    const saved = await save(request(false), 'updateByID', { finishSignature: 'old look' })

    expect(saved.finishSignature).toBe('old look')
    expect(finishFiles).not.toHaveBeenCalled()
  })

  // The storage plugin saves the photo a second time while storing the files.
  it('never finishes the same files twice', async () => {
    const req = request(true)
    for (const hook of Photos.hooks!.beforeChange as CollectionBeforeChangeHook[]) await hook({ data: {}, req, context: req.context } as never)
    req.context.skipCloudStorage = true
    await finish(req, 'updateByID')
    expect(finishFiles).not.toHaveBeenCalled() // the files are not all stored yet
    delete req.context.skipCloudStorage
    await finish(req, 'create')
    await finish(req, 'create')

    expect(finishFiles).toHaveBeenCalledTimes(1)
  })

  it('stays marked as out of date when finishing did not complete', async () => {
    finishFiles.mockResolvedValue(null)

    await save(request(true))

    expect(marker()).toEqual([])
  })

  it('still succeeds when finishing the files or recording it fails', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    finishFiles.mockRejectedValueOnce(new Error('storage down'))
    updateOne.mockRejectedValue(new Error('database down'))

    await expect(save(request(true))).resolves.toBeDefined()
    await expect(save(request(true))).resolves.toBeDefined()
  })
})
