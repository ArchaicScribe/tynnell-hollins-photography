import { getPayload } from 'payload'
import config from '@payload-config'
import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { readSiteDesign } from '@/app/lib/siteDesign'
import { DesignClient } from './DesignClient'

// Site-wide theme editor (TYN-314), modeled on Pixieset's Design page - admin
// only, matching Site Config/Booking Settings/Availability's existing
// isAdmin restriction (branding changes affect the whole public site).
export const dynamic = 'force-dynamic'
export const metadata = { title: 'Design' }

export default async function DesignPage() {
  const payload = await getPayload({ config })
  const { user } = await payload.auth({ headers: await headers() })
  if (!user) redirect('/admin/login')
  if (user.role !== 'admin') redirect('/studio')

  const theme = await readSiteDesign().catch((err) => {
    console.error('[design] could not read the site design:', err)
    return null
  })
  if (!theme) {
    return (
      <p role="alert" style={{ padding: 40, color: '#e6e1de', background: '#0a0a0a', minHeight: '100vh', margin: 0 }}>
        Could not load your design settings. Reload this page to try again.
      </p>
    )
  }

  return <DesignClient initialTheme={theme} />
}
