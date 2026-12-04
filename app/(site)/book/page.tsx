import { Suspense } from 'react'
import type { Metadata } from 'next'
import Link from 'next/link'
import { getPayload } from 'payload'
import config from '@payload-config'
import BookClient, { type BookingPackage } from './BookClient'
import styles from './page.module.css'
import { getActiveOoo } from '@/app/lib/availability'
import { MIN_LEAD_TIME_HOURS, MAX_BOOKING_MONTHS, computeBookingDateBounds } from '@/app/lib/validation'

// OOO banner is time-sensitive - shorter revalidate so it appears within 1 minute of being set
export const revalidate = 60

export const metadata: Metadata = {
  title: 'Book a Session',
  description: 'Reserve your date with a deposit. Choose from weddings, portraits, families, engagements, maternity, and brand sessions.',
}

export default async function BookPage() {
  const payload = await getPayload({ config })

  const [{ docs }, availability, bookingSettings] = await Promise.all([
    payload.find({
      collection: 'services',
      sort: 'displayOrder',
      depth: 0,
      limit: 50,
    }),
    payload.findGlobal({ slug: 'availability' }).catch(() => null),
    payload.findGlobal({ slug: 'booking-settings' }).catch(() => null),
  ])

  // Checkout refuses an amount of 0, so a package with nothing to pay is not offered.
  const packages: BookingPackage[] = docs.filter(s => (s.depositAmount ?? 0) > 0).map(s => ({
    id: String(s.id),
    eyebrow: s.eyebrow ?? undefined,
    title: s.title,
    description: s.description ?? undefined,
    depositAmount: s.depositAmount ?? 0,
  }))

  const ooo = Array.isArray(availability?.blockedRanges)
    ? getActiveOoo(availability.blockedRanges)
    : null

  const minLeadHours = typeof bookingSettings?.minLeadTimeHours === 'number'
    ? bookingSettings.minLeadTimeHours
    : MIN_LEAD_TIME_HOURS
  const maxMonths = typeof bookingSettings?.maxBookingMonths === 'number'
    ? bookingSettings.maxBookingMonths
    : MAX_BOOKING_MONTHS

  const { minDate, maxDate } = computeBookingDateBounds({ minLeadTimeHours: minLeadHours, maxBookingMonths: maxMonths })

  return (
    <main className={styles.page}>
      <section className={styles.hero} aria-label="Book a Session">
        <div className={styles.heroOverlay} />
        <div className={styles.heroContent}>
          <p className={styles.eyebrow}>Reserve Your Date</p>
          <h1 className={styles.heading}>Book a Session</h1>
        </div>
      </section>

      {ooo && (
        <div className={styles.oooBanner} role="note" aria-label="Availability notice">
          <p className={styles.oooMessage}>{ooo.message}</p>
        </div>
      )}

      {packages.length > 0 && (
        <div className={styles.intro}>
          <p className={styles.subheading}>
            A deposit secures your date. The remaining balance is due before your session.
            Have questions first?{' '}
            <Link href="/contact" className={styles.subheadingLink}>Send an inquiry.</Link>
          </p>
        </div>
      )}

      <Suspense fallback={null}>
        <BookClient packages={packages} hasServices={docs.length > 0} minDate={minDate} maxDate={maxDate} />
      </Suspense>
    </main>
  )
}
