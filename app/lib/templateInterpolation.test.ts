import { describe, it, expect } from 'vitest'
import { interpolateHtml, interpolateText } from './templateInterpolation'

// Her email templates, filled in with what a client typed.
describe('email templates', () => {
  it('fill in the names she asked for and keep her line breaks', () => {
    expect(interpolateHtml('Hi {{name}},\r\nsee you, {{name}}\n{{unknown}}', { name: 'Jane' })).toBe('Hi Jane,<br />see you, Jane<br />{{unknown}}')
  })

  it('never let a typed value become markup in the message', () => {
    const result = interpolateHtml('Hi {{clientName}}', { clientName: '<script>alert(1)</script>' })

    expect(result).toBe('Hi &lt;script&gt;alert(1)&lt;/script&gt;')
  })

  it('never let a typed value add a header to the subject line', () => {
    expect(interpolateText('Subject: {{clientName}}', { clientName: 'Jane\r\nBcc: evil@example.com' })).not.toMatch(/[\r\n]/)
    expect(interpolateText('Hi {{clientName}}', { clientName: "O'Brien" })).toBe("Hi O'Brien")
  })
})
