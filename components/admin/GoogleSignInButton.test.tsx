// @vitest-environment jsdom
import { describe, it, expect, afterEach } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'
import { GoogleSignInButton } from './GoogleSignInButton'

function showError(reason: string) {
  window.history.pushState({}, '', `/admin/login?sso_error=${reason}`)
  render(<GoogleSignInButton />)
  return screen.getByRole('alert').textContent ?? ''
}

afterEach(() => window.history.pushState({}, '', '/'))

// The reasons app/api/auth/google/callback sends back to the sign-in page.
describe('a Google sign-in that did not work', () => {
  it('is explained, differently for each reason', () => {
    const messages = ['invalid_state', 'token_exchange_failed', 'invalid_token', 'user_not_found', 'server_error'].map((reason) => {
      const message = showError(reason)
      cleanup()
      return message
    })

    expect(new Set(messages).size).toBe(messages.length)
    expect(messages.every((message) => message.length > 0)).toBe(true)
  })
})
