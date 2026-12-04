import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { S3Client, DeleteObjectCommand } from '@aws-sdk/client-s3'
import { uploadedFreebieKey, deleteR2Object } from './r2'

const env = { ...process.env }
const media = 'https://media.tynnellhollinsphotography.com'
const key = 'files/adbd4cbe-d021-47c6-b7f9-38dcfbb294fe-upload-test-guide.pdf'

beforeEach(() => {
  process.env.R2_PUBLIC_URL = media
  process.env.R2_ACCOUNT_ID = 'acct'
  process.env.R2_BUCKET = 'bucket'
})

afterEach(() => {
  process.env = { ...env }
  vi.restoreAllMocks()
})

describe('uploadedFreebieKey', () => {
  it('finds the storage key of a guide uploaded from Site Settings', () => {
    expect(uploadedFreebieKey(`${media}/${key}`)).toBe(key)
  })

  it('copes with a trailing slash on the media address setting', () => {
    process.env.R2_PUBLIC_URL = `${media}/`

    expect(uploadedFreebieKey(`${media}/${key}`)).toBe(key)
  })

  // The same storage holds her photos, and what this finds gets deleted.
  it('leaves alone anything it did not upload', () => {
    const others = [
      `${media}/photos/wedding-01.jpg`,
      `${media}/files/adbd4cbe-d021-47c6-b7f9-38dcfbb294fe-x.pdf/../../photos/a.jpg`,
      // Another site's address of the same length as hers.
      `${media.replace('.com', '.net')}/${key}`,
    ]
    for (const url of others) {
      expect.soft(uploadedFreebieKey(url), url).toBeNull()
    }
  })
})

describe('deleteR2Object', () => {
  it('deletes the object from the bucket', async () => {
    const send = vi.spyOn(S3Client.prototype, 'send').mockResolvedValue({} as never)

    await deleteR2Object(key)

    const command = send.mock.calls[0][0]
    expect(command).toBeInstanceOf(DeleteObjectCommand)
    expect(command.input).toEqual({ Bucket: 'bucket', Key: key })
  })
})
