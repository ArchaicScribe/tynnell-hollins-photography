'use client'
import type { ImgHTMLAttributes } from 'react'

// A picture in a builder page. It is a browser component so that the page's data, which the site
// fetches ahead of time for every linked page, does not tell the browser to download that page's
// pictures. The page being viewed still asks for them early. Use this instead of <img> in blocks.
export default function PageImage(props: ImgHTMLAttributes<HTMLImageElement>) {
  // eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text
  return <img {...props} />
}
