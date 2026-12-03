import type { Metadata } from 'next'
import styles from './page.module.css'
import { CONTACT_EMAIL, splitBrand } from '@/app/lib/constants'
import { getSiteConfig } from '@/app/lib/siteConfig'
import { getSiteDesign } from '@/app/lib/siteDesign'
import ComingSoonForm from './ComingSoonForm'

export const metadata: Metadata = {
  title: 'Coming Soon | Tynnell Hollins Photography',
  description: 'Tynnell Hollins Photography, Albuquerque wedding and portrait photographer. Launching soon.',
  robots: { index: false, follow: false },
}

// Same window as the other public pages, so a settings change shows without a deploy.
export const revalidate = 120

export default async function ComingSoonPage() {
  const [site, theme] = await Promise.all([getSiteConfig(), getSiteDesign()])
  const brand = splitBrand(site.title)

  return (
    <main className={styles.main}>
      <div className={styles.photo} aria-hidden="true" />

      <div className={styles.panel}>
        <div className={styles.content}>
          {/* The wordmark as the site's menu bar sets it, or the logo from /design. */}
          <h1 className={styles.brand} aria-label={site.title}>
            {theme.logoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={theme.logoUrl} alt="" className={`${styles.logo} no-photo-treatment`} />
            ) : (
              <>
                <span className={styles.brandMark}>{brand.mark}</span>
                {brand.sub && <span className={styles.brandSub}>{brand.sub}</span>}
              </>
            )}
          </h1>
          <p className={styles.tagline}>Lost in the Moment, Found in Forever</p>
          <p className={styles.message}>Something beautiful is coming.</p>
          <a href={`mailto:${CONTACT_EMAIL}`} className={styles.email}>
            {CONTACT_EMAIL}
          </a>

          <div className={styles.divider} aria-hidden="true" />

          <h2 className={styles.formHeading}>Inquire about a session</h2>
          <ComingSoonForm />
        </div>
      </div>
    </main>
  )
}
