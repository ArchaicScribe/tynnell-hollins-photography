import Link from 'next/link'
import styles from './Testimonials.module.css'

export interface Testimonial {
  _id: string
  clientName: string
  quote: string
  sessionType?: string
}

interface Props {
  testimonials: Testimonial[]
}

export default function Testimonials({ testimonials }: Props) {
  // Only reviews she added herself. With none, the section is left out.
  if (testimonials.length === 0) return null

  return (
    <section className={styles.section}>
      <div className={styles.header}>
        <p className={styles.eyebrow}>Kind Words</p>
        <h2 className={styles.heading}>What Clients Say</h2>
      </div>
      <div className={styles.grid}>
        {testimonials.map((t) => (
          <figure key={t._id} className={styles.card}>
            <span className={styles.openQuote} aria-hidden="true">&ldquo;</span>
            <blockquote className={styles.quote}>{t.quote}</blockquote>
            <figcaption className={styles.author}>
              <span className={styles.name}>{t.clientName}</span>
              {t.sessionType && <span className={styles.session}>{t.sessionType} Session</span>}
            </figcaption>
          </figure>
        ))}
      </div>
      <div className={styles.footer}>
        <Link href="/testimonials" className={styles.cta}>Read more kind words</Link>
      </div>
    </section>
  )
}
