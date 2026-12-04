// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup } from '@testing-library/react'
import { DesignSections } from './DesignPanelShared'
import { DEFAULT_THEME, type SiteTheme } from '@/app/lib/siteTheme'

afterEach(cleanup)

function renderPanel(theme: Partial<SiteTheme> = {}, open: string | null = 'navbar') {
  const set = vi.fn()
  render(
    <DesignSections
      theme={{ ...DEFAULT_THEME, ...theme }}
      set={set}
      open={open}
      setOpen={vi.fn()}
      ImagePickerField={() => null}
    />,
  )
  return set
}

// TYN-352: the navbar colors are optional. Empty means "follow the button
// colors", so unlike every other color control there has to be a way back.
describe('Design panel settings', () => {
  it('saves a typed navbar color, and can clear it back to the button colors', () => {
    const set = renderPanel({ colorNavBg: '#102030', colorNavText: '#f0e0d0' })

    fireEvent.change(screen.getByRole('textbox', { name: 'Navbar color' }), { target: { value: '#203040' } })
    fireEvent.change(screen.getByRole('textbox', { name: 'Navbar text color' }), { target: { value: '#e0d0c0' } })
    fireEvent.click(screen.getByRole('button', { name: 'Use button color' }))
    fireEvent.click(screen.getByRole('button', { name: 'Use button text color' }))

    expect(set.mock.calls).toEqual([
      ['colorNavBg', '#203040'],
      ['colorNavText', '#e0d0c0'],
      ['colorNavBg', ''],
      ['colorNavText', ''],
    ])
  })

  it('saves the performance and soft edge switches to their own settings', () => {
    const performance = renderPanel({}, 'performance')
    fireEvent.click(screen.getByRole('checkbox', { name: /Performance mode/ }))
    cleanup()
    const texture = renderPanel({ softBandEdges: true }, 'texture')
    fireEvent.click(screen.getByLabelText('Soft section edges'))

    expect(performance).toHaveBeenCalledWith('performanceMode', true)
    expect(texture).toHaveBeenCalledWith('softBandEdges', false)
  })
})
