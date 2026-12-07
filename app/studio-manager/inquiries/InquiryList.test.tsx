// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { InquiryList, type SavedInquiry } from './InquiryList'

const inquiry = (id: number, name: string, emailed: boolean): SavedInquiry => ({
  id,
  name,
  email: `${name.toLowerCase()}@example.com`,
  phone: null,
  form: 'Front page',
  details: null,
  message: 'Hello',
  emailed,
  received: 'December 20, 2026',
})

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('her inquiries in the studio', () => {
  it('point out the ones that never reached her email', () => {
    render(<InquiryList inquiries={[inquiry(1, 'Sam', true), inquiry(2, 'Ari', false)]} />)

    const [sam, ari] = screen.getAllByRole('article')
    expect(sam.textContent).not.toContain('did not reach your email')
    expect(ari.textContent).toContain('did not reach your email')
  })

  it('are deleted only after she says yes, and stay on screen if that fails', async () => {
    const request = vi.fn(async () => ({ ok: false }))
    vi.stubGlobal('fetch', request)
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false)
    render(<InquiryList inquiries={[inquiry(1, 'Sam', true)]} />)

    fireEvent.click(screen.getByRole('button', { name: 'Delete' }))
    expect(request).not.toHaveBeenCalled()

    confirm.mockReturnValue(true)
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }))
    await waitFor(() => expect(screen.getByRole('alert').textContent).toMatch(/could not be deleted/i))
    expect(screen.getByRole('article').textContent).toContain('Sam')

    request.mockResolvedValue({ ok: true })
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }))
    await waitFor(() => expect(screen.queryByRole('article')).toBeNull())
  })
})
