import { getPayload } from 'payload'
import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import payloadConfig from '@payload-config'
import { StudioManagerClient } from './StudioManagerClient'
import { readRevenue } from './revenue'

export const dynamic = 'force-dynamic'

export default async function StudioManagerPage() {
  const payload = await getPayload({ config: payloadConfig })
  const { user } = await payload.auth({ headers: await headers() })
  if (!user) redirect('/admin/login')

  const firstName = (user.email ?? '').split('@')[0].split('.')[0]
  const displayName = firstName.charAt(0).toUpperCase() + firstName.slice(1)

  // Money is for admins only, like the orders list (/api/admin/recent-orders).
  const revenue = user.role === 'admin' ? await readRevenue(new Date()) : null

  return <StudioManagerClient name={displayName} userName={user.email ?? ''} revenue={revenue} />
}
