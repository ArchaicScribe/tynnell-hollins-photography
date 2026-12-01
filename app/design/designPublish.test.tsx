// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, act, cleanup } from '@testing-library/react'

vi.mock('next/link', () => ({
  default: ({ children, ...rest }: React.AnchorHTMLAttributes<HTMLAnchorElement>) => <a {...rest}>{children}</a>,
}))

import { DesignClient } from './DesignClient'
import { DEFAULT_THEME } from '@/app/lib/siteTheme'

// Publishing the design: failures must be told, nothing typed may be lost, and only what was
// changed here is sent, so an editor holding old settings cannot put them back.

let sent: Record<string, unknown>[]
let answer: () => Promise<Response>

beforeEach(() => {
  sent = []
  answer = async () => new Response('{"ok":true}', { status: 200 })
  vi.stubGlobal('fetch', vi.fn((_url: string, init?: RequestInit) => {
    sent.push(JSON.parse(String(init?.body ?? '{}')))
    return answer()
  }))
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const show = () => render(<DesignClient initialTheme={{ ...DEFAULT_THEME, logoUrl: '/logo.png' }} />)
const press = (name: string | RegExp) => act(async () => { fireEvent.click(screen.getByRole('button', { name })) })
const typeColour = async (value: string) => {
  if (!screen.queryByText('Background color')) await press(/Colors/)
  const label = screen.getByText('Background color')
  const input = label.parentElement!.querySelector<HTMLInputElement>('input[type="text"]')!
  await act(async () => { fireEvent.change(input, { target: { value } }) })
}
const leaving = () => {
  const event = new Event('beforeunload', { cancelable: true })
  window.dispatchEvent(event)
  return event.defaultPrevented
}

describe('publishing the design', () => {
  it('sends only what was changed', async () => {
    show()
    await typeColour('#E4E2D8')
    await press('Publish')

    expect(sent).toEqual([{ colorBg: '#E4E2D8' }])
    expect(screen.getByRole('button', { name: 'Published' })).toBeTruthy()
  })

  it.each([
    ['the sign-in has ended', async () => new Response('{}', { status: 401 }), 'You have been signed out. Sign in again, then retry.'],
    ['the server refuses a value', async () => new Response('{"error":"That is not a colour."}', { status: 400 }), 'That is not a colour.'],
    ['there is no connection', async () => { throw new TypeError('offline') }, 'Could not reach the server. Check your connection and try again.'],
  ])('says so when %s', async (_why, reply, message) => {
    answer = reply
    show()
    await typeColour('#E4E2D8')
    await press('Publish')

    expect(screen.getByRole('alert').textContent).toBe(message)
    expect(screen.getByRole('button', { name: 'Publish' })).toBeTruthy()
  })

  it('does not call a change made during publishing published', async () => {
    let finish!: () => void
    answer = () => new Promise((resolve) => { finish = () => resolve(new Response('{}', { status: 200 })) })
    show()
    await typeColour('#111111')
    await press('Publish')
    await typeColour('#222222')
    await act(async () => { finish() })

    expect(screen.queryByRole('button', { name: 'Published' })).toBeNull()
    answer = async () => new Response('{}', { status: 200 })
    await press('Publish')
    expect(sent.at(-1)).toEqual({ colorBg: '#222222' })
  })

  it('warns before the page is left with changes that are not published', async () => {
    const asked = vi.fn(() => false)
    vi.stubGlobal('confirm', asked)
    show()
    expect(leaving()).toBe(false)

    await typeColour('#E4E2D8')
    expect(leaving()).toBe(true)
    expect(fireEvent.click(screen.getByRole('link', { name: /Studio/ }))).toBe(false)
    expect(asked).toHaveBeenCalledOnce()

    await press('Publish')
    expect(leaving()).toBe(false)
  })
})

describe('Apply to all photos', () => {
  it('keeps its progress when the Texture section is closed and opened again', async () => {
    vi.stubGlobal('fetch', vi.fn(() => new Promise<Response>(() => {})))
    show()
    await press(/Texture/)
    await press('Apply to all photos')
    await press(/Fonts/)
    await press(/Texture/)

    expect(screen.getByText('Finding your photos...')).toBeTruthy()
    expect((screen.getByRole('button', { name: 'Apply to all photos' }) as HTMLButtonElement).disabled).toBe(true)
    expect(leaving()).toBe(true)
  })
})
