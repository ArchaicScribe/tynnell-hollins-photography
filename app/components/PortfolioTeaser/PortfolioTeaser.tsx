import Link from 'next/link'
import { ProtectedImage } from '@/app/components/ProtectedImage/ProtectedImage'
import styles from './PortfolioTeaser.module.css'
import { usableAlt } from '@/app/lib/photoAlt'
import { categoryPage } from '@/app/lib/categoryPage'

export interface FeaturedPhoto {
  id: string
  title?: string | null
  caption?: string | null
  alt?: string | null
  imageUrl: string | null
  category?: string
}

interface Props {
  photos: FeaturedPhoto[]
}

const TAPE_ANGLES = [-2, 1.5, -1, 2.5, -1.8, 1]

export default function PortfolioTeaser({ photos }: Props) {
  // Only what exists is shown: an empty frame with a label reads as an unfinished site.
  const shown = photos.filter(photo => photo.imageUrl).slice(0, TAPE_ANGLES.length)
  if (shown.length === 0) return null

  return (
    <section className={styles.section}>
      <div className={styles.header}>
        <h2 className={styles.heading}>A Few Favorites</h2>
        <p className={styles.subheading}>Every frame tells a story</p>
      </div>
      <div className={styles.grid}>
        {shown.map((photo, i) => (
          <Link
            key={photo.id}
            href={categoryPage(photo.category)?.href ?? '/portfolio'}
            className={styles.card}
            style={{ '--rotation': `${TAPE_ANGLES[i]}deg` } as React.CSSProperties}
            aria-label={`View ${photo.category ?? 'portfolio'} gallery`}
          >
            <div className={styles.imageSlot}>
              <ProtectedImage
                src={photo.imageUrl as string}
                alt={usableAlt(photo.alt) ?? usableAlt(photo.title) ?? ''}
                fill
                sizes="(max-width: 768px) 100vw, 33vw"
                className={styles.photo}
              />
            </div>
            {/* The public caption only: the title is her private name for the photo. */}
            <div className={styles.caption}>{photo.caption}</div>
          </Link>
        ))}
      </div>
      <div className={styles.cta}>
        <Link href="/portfolio" className={styles.ctaButton}>View All Work</Link>
      </div>
    </section>
  )
}
