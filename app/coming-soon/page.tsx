import type { Metadata } from 'next'
import { getPayload } from 'payload'
import config from '@payload-config'
import styles from './page.module.css'
import { CANONICAL_URL, CONTACT_EMAIL } from '@/app/lib/constants'
import { getLandingTimeOff, type LandingTimeOff } from '@/app/lib/availability'
import ComingSoonForm from './ComingSoonForm'

// The out of office notice starts and ends by date, so the page is rebuilt as the days pass.
export const revalidate = 60

const DESCRIPTION = 'Tynnell Hollins Photography, Albuquerque wedding and portrait photographer. Launching soon.'

export const metadata: Metadata = {
  metadataBase: new URL(CANONICAL_URL),
  title: 'Coming Soon | Tynnell Hollins Photography',
  description: DESCRIPTION,
  robots: { index: false, follow: false },
  // What a message or social post shows when someone shares the address.
  openGraph: { type: 'website', url: '/', siteName: 'Tynnell Hollins Photography', title: 'Tynnell Hollins Photography', description: DESCRIPTION, locale: 'en_US' },
  twitter: { card: 'summary_large_image' },
}

// This is the only page visitors can see before launch, so it comes up without the notice rather
// than not at all.
async function readTimeOff(): Promise<LandingTimeOff | null> {
  try {
    const payload = await getPayload({ config })
    const availability = await payload.findGlobal({ slug: 'availability' })
    return getLandingTimeOff(availability?.blockedRanges ?? [])
  } catch (err) {
    console.error('[coming-soon] could not read availability:', err)
    return null
  }
}

export default async function ComingSoonPage() {
  const timeOff = await readTimeOff()

  return (
    <main className={styles.main}>
      <div className={styles.content}>
        <p className={styles.tagline}>Lost in the Moment, Found in Forever</p>
        <h1 className={styles.name}>Tynnell Hollins Photography</h1>
        <p className={styles.message}>Something beautiful is coming.</p>
        {timeOff && (
          <div className={styles.notice} role="note" aria-label="Out of office">
            <p className={styles.noticeHeading}>Out of Office</p>
            <p className={styles.noticeDates}>{timeOff.dates}</p>
            <p className={styles.noticeText}>
              Thank you for visiting. It would be a pleasure to hear about your plans
              {timeOff.startsOn
                ? `. Inquiries sent from ${timeOff.startsOn} will receive a personal reply after ${timeOff.lastDay}.`
                : `, and every inquiry will receive a personal reply after ${timeOff.lastDay}.`}
            </p>
          </div>
        )}
        <a href={`mailto:${CONTACT_EMAIL}`} className={styles.email}>
          {CONTACT_EMAIL}
        </a>

        <div className={styles.divider} aria-hidden="true" />

        <p className={styles.formHeading}>Inquire about a session</p>
        <ComingSoonForm repliesAfter={timeOff && !timeOff.startsOn ? timeOff.lastDay : undefined} />
      </div>
    </main>
  )
}
