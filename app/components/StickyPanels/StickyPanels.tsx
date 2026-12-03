'use client'

import { useActiveOnScroll } from '@/app/hooks/useActiveOnScroll'
import { filledPanels, photoFor, type StickyPanel } from './panels'
import styles from './StickyPanels.module.css'

export type { StickyPanel }

// Rising Roots "things that make my heart full" / "what's included": one
// photo pinned on one side while short panels scroll past on the other, the
// photo changing to match the panel in view. A general version of the
// sticky testimonials layout, for any content.
export default function StickyPanels({
  heading,
  panels,
  photoSide = 'left',
}: {
  heading?: string
  panels: StickyPanel[]
  photoSide?: 'left' | 'right'
}) {
  const shown = filledPanels(panels)
  const { activeIndex, itemRef } = useActiveOnScroll(shown.length)

  if (shown.length === 0) return null

  const photo = photoFor(shown, activeIndex)

  return (
    <div className={styles.wrap}>
      {heading && <h2 className={styles.heading}>{heading}</h2>}
      <div className={`${styles.layout} ${photoSide === 'right' ? styles.photoRight : ''}`}>
        <div className={styles.photoCol} data-testid="sticky-panels-photo">
          <div className={styles.photoFrame}>
            {photo && (
              // Plain <img>, like the rest of the builder blocks, so the
              // editor canvas and the public page render the same thing.
              // eslint-disable-next-line @next/next/no-img-element
              <img key={photo.imageUrl} src={photo.imageUrl} alt={photo.heading} className={styles.photo} />
            )}
          </div>
        </div>
        <div className={styles.panels}>
          {shown.map((p, i) => (
            <article key={i} ref={itemRef(i)} className={styles.panel}>
              {p.heading && <h3 className={styles.panelHeading}>{p.heading}</h3>}
              {p.text && <p className={styles.panelText}>{p.text}</p>}
            </article>
          ))}
        </div>
      </div>
    </div>
  )
}
