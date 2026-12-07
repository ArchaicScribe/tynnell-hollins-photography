import { getPayload } from 'payload'
import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import payloadConfig from '@payload-config'
import { STUDIO_TIME_ZONE } from '@/app/lib/studioTime'
import { InquiryList } from './InquiryList'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Inquiries' }

const NEWEST = 500

export default async function InquiriesPage() {
  const payload = await getPayload({ config: payloadConfig })
  const { user } = await payload.auth({ headers: await headers() })
  if (!user) redirect('/admin/login')
  if (user.role !== 'admin') redirect('/studio')

  const { docs } = await payload.find({ collection: 'inquiries', sort: '-createdAt', depth: 0, limit: NEWEST })
  const inquiries = docs.map((doc) => ({
    id: doc.id,
    name: doc.name,
    email: doc.email,
    phone: doc.phone ?? null,
    form: doc.form ?? null,
    details: doc.details ?? null,
    message: doc.message ?? null,
    emailed: doc.emailed === true,
    received: new Date(doc.createdAt).toLocaleString('en-US', {
      month: 'long',
      day: 'numeric',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      timeZone: STUDIO_TIME_ZONE,
    }),
  }))

  return <InquiryList inquiries={inquiries} />
}
