import { getPayload } from 'payload'
import config from '@payload-config'
import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { PhotoLibraryClient } from './PhotoLibraryClient'
import { toLibraryPhoto } from './libraryPhoto'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Photo Library' }

export default async function PhotoLibraryPage() {
  const payload = await getPayload({ config })
  const { user } = await payload.auth({ headers: await headers() })
  if (!user) redirect('/admin/login')

  const { docs } = await payload.find({
    collection: 'photos',
    limit: 500,
    depth: 0,
    sort: '-createdAt',
  })

  const photos = docs.map(toLibraryPhoto)

  return <PhotoLibraryClient initialPhotos={photos} />
}
