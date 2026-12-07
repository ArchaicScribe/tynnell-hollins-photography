'use client'
import { useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'

// `studio` is set while the website is hidden: it names whose gallery this is, in place of
// the link back into the website.
type Props = { slug: string; studio?: string }

export function GalleryPasswordGate({ slug, studio }: Props) {
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const router = useRouter()

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (!password.trim() || loading) return
    setLoading(true)
    setError('')
    try {
      const res = await fetch('/api/gallery-auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ slug, password }),
      })
      if (res.ok) {
        router.refresh()
      } else if (res.status === 429) {
        setError('Too many attempts. Please try again later.')
      } else if (res.status >= 500) {
        setError('Something went wrong. Please try again in a moment.')
      } else {
        setError('Incorrect password. Please try again.')
      }
    } catch {
      setError('Something went wrong. Please try again.')
    }
    setLoading(false)
  }

  return (
    <main style={{
      minHeight: '100vh',
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      justifyContent: 'center',
      background: 'var(--color-bg, #0C0C0C)',
      padding: '2rem',
    }}>
      <div style={{ textAlign: 'center', maxWidth: 420, width: '100%' }}>
        <div style={{
          fontSize: '2rem',
          marginBottom: '1.5rem',
          opacity: 0.35,
          color: 'var(--color-detail, #9B9A9A)',
        }} aria-hidden="true">&#128274;</div>

        {studio && (
          <p style={{
            fontFamily: 'var(--font-heading, Archivo, sans-serif)',
            fontSize: '0.75rem',
            color: 'var(--color-detail, #9B9A9A)',
            letterSpacing: '0.18em',
            textTransform: 'uppercase',
            margin: '0 0 0.75rem',
          }}>{studio}</p>
        )}

        <h1 style={{
          fontFamily: 'var(--font-display, Tangerine, serif)',
          fontSize: 'clamp(2.5rem, 6vw, 3.5rem)',
          fontWeight: 400,
          color: 'var(--color-heading, #D6D1CE)',
          margin: '0 0 0.5rem',
          letterSpacing: '0.02em',
          lineHeight: 1.2,
        }}>
          Private Gallery
        </h1>

        <p style={{
          fontFamily: 'var(--font-heading, Archivo, sans-serif)',
          fontSize: '0.88rem',
          color: 'var(--color-detail, #9B9A9A)',
          margin: '0 0 2rem',
          lineHeight: 1.6,
        }}>
          Enter the password to view this gallery.
        </p>

        <form onSubmit={submit} style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', alignItems: 'center' }}>
          <input
            type="password"
            aria-label="Album password"
            value={password}
            onChange={e => setPassword(e.target.value)}
            placeholder="Enter password"
            autoFocus
            required
            style={{
              background: 'var(--color-bg-accent, #131313)',
              border: '1px solid var(--color-detail, #9B9A9A)',
              borderRadius: 6,
              padding: '0.75rem 1rem',
              color: 'var(--color-body, #E6E1DE)',
              fontFamily: 'var(--font-body, "Roboto Mono", monospace)',
              // 16px or iPhones zoom the page when the field is tapped.
              fontSize: '1rem',
              width: '100%',
              boxSizing: 'border-box',
              textAlign: 'center',
              letterSpacing: '0.1em',
            }}
          />

          {error && (
            <p role="alert" style={{
              fontFamily: 'var(--font-heading, Archivo, sans-serif)',
              fontSize: '0.78rem',
              color: 'var(--color-error, #c87171)',
              margin: 0,
            }}>{error}</p>
          )}

          <button
            type="submit"
            disabled={loading || !password.trim()}
            style={{
              background: 'var(--color-btn-bg, #9B9A9A)',
              border: 'none',
              color: 'var(--color-btn-text, #0C0C0C)',
              borderRadius: 6,
              padding: '0.75rem 2rem',
              fontFamily: 'var(--font-heading, Archivo, sans-serif)',
              fontSize: '0.8rem',
              fontWeight: 700,
              letterSpacing: '0.08em',
              textTransform: 'uppercase',
              cursor: (loading || !password.trim()) ? 'not-allowed' : 'pointer',
              opacity: (loading || !password.trim()) ? 0.45 : 1,
              transition: 'opacity .15s',
              width: '100%',
            }}
          >
            {loading ? 'Checking...' : 'View Gallery'}
          </button>
        </form>

        {!studio && (
          <Link href="/portfolio" style={{
            display: 'inline-block',
            marginTop: '1.75rem',
            fontFamily: 'var(--font-heading, Archivo, sans-serif)',
            fontSize: '0.75rem',
            color: 'var(--color-detail, #9B9A9A)',
            textDecoration: 'none',
            letterSpacing: '0.05em',
          }}>
            &#8592; Back to Portfolio
          </Link>
        )}
      </div>
    </main>
  )
}
