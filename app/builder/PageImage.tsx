'use client'
import type { ImgHTMLAttributes } from 'react'
import { useDescribe } from './PhotoDescriptions'

// A picture in a builder page. It is a browser component so that the page's data, which the site
// fetches ahead of time for every linked page, does not tell the browser to download that page's
// pictures. The page being viewed still asks for them early. Use this instead of <img> in blocks.
// A `decorative` picture, such as a faded background, is left without words.
// A picture waits until it is near the screen unless the block says the page is `opening` on it:
// everything asked for at once shares one connection, and the opening photo arrived last.
export default function PageImage({ decorative, opening, alt, ...props }: ImgHTMLAttributes<HTMLImageElement> & { decorative?: boolean; opening?: boolean }) {
  const describe = useDescribe()
  // eslint-disable-next-line @next/next/no-img-element
  return <img loading={opening ? 'eager' : 'lazy'} fetchPriority={opening ? 'high' : undefined} decoding="async" {...props} alt={decorative ? '' : describe(props.src, alt)} />
}
