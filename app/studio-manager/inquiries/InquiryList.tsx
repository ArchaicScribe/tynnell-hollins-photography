'use client'

import { useState } from 'react'
import Link from 'next/link'

const ui = 'var(--font-heading, Archivo), sans-serif'

export interface SavedInquiry {
  id: number
  name: string
  email: string
  phone: string | null
  form: string | null
  details: string | null
  message: string | null
  emailed: boolean
  received: string
}

// The address is typed by a visitor, so nothing in it may add to the link.
const replyLink = (email: string) =>
  `mailto:${encodeURIComponent(email).replace('%40', '@')}?subject=${encodeURIComponent('Your inquiry')}`

const quiet = { margin: 0, fontSize: 13, color: '#8a8886', fontFamily: ui }
const action = { fontSize: 13, fontFamily: ui, borderRadius: 6, padding: '6px 14px', cursor: 'pointer', textDecoration: 'none' }

export function InquiryList({ inquiries }: { inquiries: SavedInquiry[] }) {
  const [shown, setShown] = useState(inquiries)
  const [failed, setFailed] = useState<number | null>(null)

  async function remove(inquiry: SavedInquiry) {
    if (!window.confirm(`Delete the inquiry from ${inquiry.name}? This cannot be undone.`)) return
    setFailed(null)
    try {
      const res = await fetch(`/api/inquiries/${inquiry.id}`, { method: 'DELETE', credentials: 'include' })
      if (!res.ok) throw new Error(`Server error ${res.status}`)
      setShown((list) => list.filter((item) => item.id !== inquiry.id))
    } catch {
      setFailed(inquiry.id)
    }
  }

  return (
    <main style={{ maxWidth: 760, margin: '0 auto', padding: '2.5rem 1.25rem' }}>
      <Link href="/studio-manager" style={{ ...quiet, textDecoration: 'none' }}>&larr; Studio Manager</Link>
      <h1 style={{ margin: '1rem 0 0.35rem', fontSize: '1.6rem', fontWeight: 700, color: '#e6e1de', fontFamily: ui }}>
        Inquiries
      </h1>
      <p style={{ ...quiet, marginBottom: '2rem' }}>
        Every message sent through your website&apos;s forms, newest first.
      </p>

      {shown.length === 0 && <p style={quiet}>No inquiries yet.</p>}

      {shown.map((inquiry) => (
        <article
          key={inquiry.id}
          style={{ background: '#161616', border: '1px solid #242424', borderRadius: 10, padding: '1.25rem 1.5rem', marginBottom: '1rem', overflowWrap: 'anywhere' }}
        >
          <h2 style={{ margin: '0 0 0.25rem', fontSize: '1.05rem', fontWeight: 600, color: '#e6e1de', fontFamily: ui }}>
            {inquiry.name}
          </h2>
          <p style={quiet}>{[inquiry.received, inquiry.form].filter(Boolean).join(' · ')}</p>
          {!inquiry.emailed && (
            <p style={{ ...quiet, color: '#f0b45e', marginTop: '0.6rem' }}>
              This one did not reach your email. Please reply from here.
            </p>
          )}
          <p style={{ ...quiet, color: '#c8c3c0', marginTop: '0.75rem' }}>
            {[inquiry.email, inquiry.phone].filter(Boolean).join(' · ')}
          </p>
          {inquiry.details && <p style={{ ...quiet, marginTop: '0.5rem', whiteSpace: 'pre-line' }}>{inquiry.details}</p>}
          {inquiry.message && (
            <p style={{ margin: '0.9rem 0 0', fontSize: 14, lineHeight: 1.6, color: '#e6e1de', fontFamily: ui, whiteSpace: 'pre-wrap' }}>
              {inquiry.message}
            </p>
          )}
          <div style={{ display: 'flex', gap: '0.6rem', marginTop: '1.1rem' }}>
            <a href={replyLink(inquiry.email)} style={{ ...action, background: '#059669', border: '1px solid #059669', color: '#fff' }}>
              Reply
            </a>
            <button type="button" onClick={() => remove(inquiry)} style={{ ...action, background: 'transparent', border: '1px solid #333', color: '#9b9a9a' }}>
              Delete
            </button>
          </div>
          {failed === inquiry.id && (
            <p role="alert" style={{ ...quiet, color: '#f87171', marginTop: '0.6rem' }}>
              It could not be deleted. Please try again.
            </p>
          )}
        </article>
      ))}
    </main>
  )
}
