'use client'

import { FadeUp } from '@/app/builder/FadeUp'
import { PinOffset } from '@/app/builder/PinOffset'
import { useActiveOnScroll } from '@/app/hooks/useActiveOnScroll'
import { filledPanels, photoFor, type StickyPanel } from './panels'
import styles from './PaneWindow.module.css'

// The Rising Roots window pane (their "things that make my heart full"): a
// full-screen photo stays put with a framed photo on it, and short sections
// scroll up over it, the framed photo changing with each one. The stage and the
// panels are siblings on the page, not one box, so the stage stays pinned while
// whatever follows slides over it too. On phones the framed photo fills the
// screen behind the words.
export default function PaneWindow({
  heading,
  headingAfter,
  backgroundImage,
  panels,
  className,
  textFadeUp = true,
}: {
  heading?: string
  headingAfter?: string
  backgroundImage?: string
  panels: StickyPanel[]
  className?: string
  textFadeUp?: boolean
}) {
  const shown = filledPanels(panels)
  const { activeIndex, itemRef } = useActiveOnScroll(shown.length)

  if (shown.length === 0) return null

  const current = photoFor(shown, activeIndex)?.imageUrl
  // Every photo is laid in the frame at once and one is shown, so a change is a
  // soft fade between two loaded pictures with no blank in between.
  const photos = [...new Map(shown.filter((p) => p.imageUrl?.trim()).map((p) => [p.imageUrl, p])).values()]
  const extra = className ? ` ${className}` : ''

  return (
    <>
      <section className={`pk-pin ${styles.stage}${extra}`} data-pin="" style={{ position: 'sticky', top: 0 }}>
        <PinOffset />
        {backgroundImage && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={backgroundImage} alt="" className={styles.backdrop} />
        )}
        {heading?.trim() && <p className={styles.before}>{heading}</p>}
        <div className={styles.frame}>
          {photos.map((p) => (
            <div key={p.imageUrl} className={styles.photo} data-pane-photo="" data-active={p.imageUrl === current ? '' : undefined}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={p.imageUrl} alt={p.heading} aria-hidden={p.imageUrl === current ? undefined : true} />
            </div>
          ))}
        </div>
        {headingAfter?.trim() && <p className={styles.after}>{headingAfter}</p>}
      </section>
      {shown.map((p, i) => (
        <section key={i} ref={itemRef(i)} className={`${styles.panel}${extra}`}>
          <div className={styles.words}>
            <FadeUp enabled={textFadeUp}>
              {p.heading && <h3 className={styles.panelHeading}>{p.heading}</h3>}
              {p.text && <p className={styles.panelText}>{p.text}</p>}
            </FadeUp>
          </div>
        </section>
      ))}
    </>
  )
}
