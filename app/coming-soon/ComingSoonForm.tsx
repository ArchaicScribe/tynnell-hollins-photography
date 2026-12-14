'use client'

import { useState, useRef, useEffect } from 'react'
import Turnstile from '@/app/components/Turnstile/Turnstile'
import styles from './page.module.css'

// Same bot checks as the contact form (TYN-357). Unset, the widget does not render and the
// server skips verification too.
const TURNSTILE_SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY

type FormState = 'idle' | 'submitting' | 'success' | 'error'

// `repliesAfter` is the last day of the time off she is on now, so the thank-you does not
// promise a reply "soon" under a notice that says otherwise.
export default function ComingSoonForm({ repliesAfter }: { repliesAfter?: string }) {
  const [state, setState] = useState<FormState>('idle')
  const [errorMsg, setErrorMsg] = useState('')
  const [turnstileToken, setTurnstileToken] = useState('')
  // A Turnstile token works once, so after any attempt the widget is remounted (new key) and the
  // spent token dropped.
  const [widgetKey, setWidgetKey] = useState(0)
  const formRef = useRef<HTMLFormElement>(null)
  const successRef = useRef<HTMLDivElement>(null)

  // The form is replaced by the thank-you, so focus moves to it and a screen reader says it.
  useEffect(() => {
    if (state === 'success') successRef.current?.focus()
  }, [state])

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (TURNSTILE_SITE_KEY && !turnstileToken) {
      setState('error')
      setErrorMsg('Please complete the verification above.')
      return
    }
    setState('submitting')
    setErrorMsg('')
    setTurnstileToken('')
    setWidgetKey((k) => k + 1)

    const fd = new FormData(e.currentTarget)
    const body = {
      name: fd.get('name') as string,
      email: fd.get('email') as string,
      phone: fd.get('phone') as string,
      eventDate: fd.get('eventDate') as string,
      message: fd.get('message') as string,
      website: fd.get('website') as string,
      turnstileToken,
    }

    try {
      const res = await fetch('/api/coming-soon-inquiry', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      const data = await res.json()
      if (!res.ok) {
        setErrorMsg(data.error ?? 'Something went wrong. Please try again.')
        setState('error')
      } else {
        formRef.current?.reset()
        setState('success')
      }
    } catch {
      setErrorMsg('Something went wrong. Please try again.')
      setState('error')
    }
  }

  if (state === 'success') {
    return (
      <div className={styles.successState} role="status" tabIndex={-1} ref={successRef}>
        <p className={styles.successEyebrow}>Message received</p>
        <p className={styles.successText}>
          Thank you for sharing your plans. A personal reply will follow {repliesAfter ? `after ${repliesAfter}` : 'soon'}.
        </p>
      </div>
    )
  }

  return (
    <form ref={formRef} className={styles.form} onSubmit={handleSubmit} noValidate>
      <div className={styles.fieldRow}>
        <div className={styles.field}>
          <label htmlFor="cs-name" className={styles.label}>Name</label>
          <input
            id="cs-name"
            name="name"
            type="text"
            required
            maxLength={100}
            autoComplete="name"
            className={styles.input}
            disabled={state === 'submitting'}
          />
        </div>
        <div className={styles.field}>
          <label htmlFor="cs-email" className={styles.label}>Email</label>
          <input
            id="cs-email"
            name="email"
            type="email"
            required
            maxLength={254}
            autoComplete="email"
            className={styles.input}
            disabled={state === 'submitting'}
          />
        </div>
      </div>

      <div className={styles.fieldRow}>
        <div className={styles.field}>
          <label htmlFor="cs-phone" className={styles.label}>
            Phone <span className={styles.optional}>(optional)</span>
          </label>
          <input
            id="cs-phone"
            name="phone"
            type="tel"
            maxLength={30}
            autoComplete="tel"
            className={styles.input}
            disabled={state === 'submitting'}
          />
        </div>
        <div className={styles.field}>
          <label htmlFor="cs-event-date" className={styles.label}>
            Event Date <span className={styles.optional}>(optional)</span>
          </label>
          <input
            id="cs-event-date"
            name="eventDate"
            type="date"
            className={`${styles.input} ${styles.dateInput}`}
            disabled={state === 'submitting'}
          />
        </div>
      </div>

      <div className={styles.field}>
        <label htmlFor="cs-message" className={styles.label}>Message</label>
        <textarea
          id="cs-message"
          name="message"
          required
          maxLength={1000}
          rows={4}
          className={styles.textarea}
          disabled={state === 'submitting'}
        />
      </div>

      {/* Honeypot: invisible and unreachable for people, filled in by bots. */}
      <div className={styles.honeypot} aria-hidden="true">
        <label htmlFor="cs-website">Website</label>
        <input id="cs-website" name="website" type="text" tabIndex={-1} autoComplete="off" />
      </div>

      {TURNSTILE_SITE_KEY && (
        <div className={styles.field}>
          <Turnstile key={widgetKey} siteKey={TURNSTILE_SITE_KEY} onVerify={setTurnstileToken} />
        </div>
      )}

      {state === 'error' && (
        <p className={styles.errorMsg} role="alert">{errorMsg}</p>
      )}

      <button
        type="submit"
        className={styles.submitBtn}
        disabled={state === 'submitting'}
        aria-busy={state === 'submitting'}
      >
        {state === 'submitting' ? 'Sending...' : 'Send Message'}
      </button>
    </form>
  )
}
