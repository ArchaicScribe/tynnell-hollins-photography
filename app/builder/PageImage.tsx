'use client'
import type { ImgHTMLAttributes } from 'react'
import { useDescribe } from './PhotoDescriptions'

// A picture in a builder page. It is a browser component so that the page's data, which the site
// fetches ahead of time for every linked page, does not tell the browser to download that page's
// pictures. The page being viewed still asks for them early. Use this instead of <img> in blocks.
// A `decorative` picture, such as a faded background, is left without words.
export default function PageImage({ decorative, alt, ...props }: ImgHTMLAttributes<HTMLImageElement> & { decorative?: boolean }) {
  const describe = useDescribe()
  // eslint-disable-next-line @next/next/no-img-element
  return <img {...props} alt={decorative ? '' : describe(props.src, alt)} />
}
