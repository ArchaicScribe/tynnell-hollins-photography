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
// screen behind the words. With `quotes` (their Home reviews) each panel is a
// large quote signed by its heading.
export default function PaneWindow({
  heading,
  headingAfter,
  backgroundImage,
  panels,
  className,
  textFadeUp = true,
  editing = false,
  quotes = false,
}: {
  heading?: string
  headingAfter?: string
  backgroundImage?: string
  panels: StickyPanel[]
  className?: string
  textFadeUp?: boolean
  editing?: boolean
  quotes?: boolean
}) {
  // A panel needs words: a photo alone would be an empty screen to scroll past.
  // It also keeps a pane of "[Placeholder]" words hidden, since the public page
  // blanks those words but keeps the photos.
  const shown = filledPanels(panels).filter((p) => p.heading?.trim() || p.text?.trim())
  const { activeIndex, itemRef } = useActiveOnScroll(shown.length)

  // An empty pane is not shown to visitors, but must stay selectable in the editor.
  if (shown.length === 0) {
    return editing ? <p className={styles.empty}>Window pane: Add a panel with some words in the sidebar.</p> : null
  }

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
          <img loading="lazy" decoding="async" src={backgroundImage} alt="" className={styles.backdrop} />
        )}
        {heading?.trim() && <h2 className={styles.before}>{heading}</h2>}
        {photos.length > 0 && (
          <div className={styles.frame} data-pane-frame="">
            {photos.map((p) => (
              <div key={p.imageUrl} className={styles.photo} data-pane-photo="" data-active={p.imageUrl === current ? '' : undefined}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img loading="lazy" decoding="async" src={p.imageUrl} alt={p.heading} aria-hidden={p.imageUrl === current ? undefined : true} />
              </div>
            ))}
          </div>
        )}
        {headingAfter?.trim() && <p className={styles.after}>{headingAfter}</p>}
      </section>
      {shown.map((p, i) => (
        <section key={i} ref={itemRef(i)} className={`${styles.panel}${extra}`}>
          {/* Shown only with motion off, when the framed photo does not stay with the reader. */}
          {p.imageUrl?.trim() && (
            // eslint-disable-next-line @next/next/no-img-element
            <img loading="lazy" decoding="async" src={p.imageUrl} alt={p.heading} className={styles.still} />
          )}
          <div className={styles.words}>
            <FadeUp enabled={textFadeUp}>
              {quotes ? (
                <figure className={styles.review}>
                  <blockquote className={styles.quote}>&ldquo;{p.text}&rdquo;</blockquote>
                  <figcaption>
                    <cite className={styles.cite}>{p.heading}</cite>
                  </figcaption>
                </figure>
              ) : (
                <>
                  {p.heading && <h3 className={styles.panelHeading}>{p.heading}</h3>}
                  {p.text && <p className={styles.panelText}>{p.text}</p>}
                </>
              )}
            </FadeUp>
          </div>
        </section>
      ))}
    </>
  )
}
