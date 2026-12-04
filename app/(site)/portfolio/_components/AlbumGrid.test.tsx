// @vitest-environment jsdom
import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import type { ReactElement } from 'react'
import AlbumGrid, { type AlbumItem } from './AlbumGrid'
import { config } from '@/app/builder/puck.config'

const albums: AlbumItem[] = [
  { id: 1, slug: 'june-wedding', title: 'June Wedding', coverUrl: null, coverAlt: '', previewUrls: [], photoCount: 40 },
  { id: 2, slug: 'fall-elopement', title: 'Fall Elopement', coverUrl: null, coverAlt: '', previewUrls: [], photoCount: 25 },
]

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const block = (config.components as Record<string, any>).AlbumGrid

describe('AlbumGrid', () => {
  // A sideways-scrolling box must be focusable, or keyboard users never reach the albums
  // past the edge of the screen.
  it('links every album from a strip a keyboard user can scroll', () => {
    render(<AlbumGrid albums={albums} layout="strip" />)

    const strip = screen.getByRole('region', { name: 'Albums' })
    expect(strip).toHaveAttribute('tabindex', '0')
    for (const [name, href] of [[/June Wedding/, '/portfolio/june-wedding'], [/Fall Elopement/, '/portfolio/fall-elopement']] as const) {
      const link = screen.getByRole('link', { name })
      expect(strip).toContainElement(link)
      expect(link).toHaveAttribute('href', href)
    }
  })

  it('leaves the block heading and button out while there are no albums', () => {
    render(block.render({ ...block.defaultProps, heading: 'A Few Favorites', buttonText: 'View more galleries', resolvedAlbums: [], puck: {} }) as ReactElement)

    expect(screen.queryByRole('heading', { name: 'A Few Favorites' })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'View more galleries' })).not.toBeInTheDocument()
  })
})
