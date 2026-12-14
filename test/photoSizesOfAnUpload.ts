// Runs Payload's own resizing with the Photos collection's settings, on a plain generated
// picture: what each size of an upload would really be, and what it would be called.
import sharp from 'sharp'
// Not part of Payload's public exports: the test is about what Payload does with our settings.
import { createImageSizes } from '../node_modules/payload/dist/uploads/image-resizing/createImageSizes.js'
import { Photos } from '@/collections/Photos'

export type MadeSize = { filename: string | null; width: number | null; height: number | null }

export async function sizesOfAnUpload(width: number, height: number): Promise<Record<string, MadeSize>> {
  const data = await sharp({ create: { width, height, channels: 3, background: '#808080' } }).jpeg().toBuffer()
  const { sizeData } = await createImageSizes({
    config: { upload: Photos.upload } as never,
    dimensions: { width, height },
    file: { data, mimetype: 'image/jpeg', name: 'photo.jpg', size: data.length } as never,
    mimeType: 'image/jpeg',
    req: {} as never,
    savedFilename: 'photo.jpg',
    sharp: sharp as never,
    staticPath: 'media',
  } as never)
  return sizeData as unknown as Record<string, MadeSize>
}
