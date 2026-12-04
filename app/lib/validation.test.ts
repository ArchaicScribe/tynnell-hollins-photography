import { describe, it, expect } from 'vitest'
import { studioToday } from './studioTime'
import {
  isValidEmail,
  isValidPhone,
  isValidSessionDate,
  anyFieldTooLong,
  escapeHtml,
  MIN_LEAD_TIME_HOURS,
  MAX_BOOKING_MONTHS,
} from './validation'

describe('isValidEmail', () => {
  it('accepts a real address and refuses a mistyped one', () => {
    expect(isValidEmail('hello@example.com')).toBe(true)
    for (const wrong of ['helloexample.com', 'hello@example', '', `${'a'.repeat(250)}@example.com`, 12345]) {
      expect.soft(isValidEmail(wrong), String(wrong).slice(0, 40)).toBe(false)
    }
  })

  // The address is used as the reply-to header of an email.
  it('refuses an address that would add its own email headers', () => {
    expect(isValidEmail('hello@example.com\r\nBcc: evil@example.com')).toBe(false)
  })
})

describe('isValidPhone', () => {
  it('accepts the ways people write a number', () => {
    for (const number of ['5551234', '(555) 123-4567', '+15551234567']) expect.soft(isValidPhone(number), number).toBe(true)
  })

  it('refuses what cannot be a phone number', () => {
    for (const wrong of ['12345', '1234567890123456', '555-CALL-NOW', '   ', 5551234567]) {
      expect.soft(isValidPhone(wrong), String(wrong)).toBe(false)
    }
  })
})

describe('isValidSessionDate', () => {
  const ymd = (d: Date) => [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-')
  const day = (daysFromToday: number, monthsFromToday = 0) => {
    const d = studioToday()
    d.setMonth(d.getMonth() + monthsFromToday)
    d.setDate(d.getDate() + daysFromToday)
    return ymd(d)
  }

  it('accepts the first day with enough notice, not the day before', () => {
    const notice = Math.ceil(MIN_LEAD_TIME_HOURS / 24)
    expect(isValidSessionDate(day(notice))).toBe(true)
    expect(isValidSessionDate(day(notice - 1))).toBe(false)
  })

  it('accepts the last day of the booking window, not the day after', () => {
    expect(isValidSessionDate(day(0, MAX_BOOKING_MONTHS))).toBe(true)
    expect(isValidSessionDate(day(1, MAX_BOOKING_MONTHS))).toBe(false)
  })

  // JavaScript would quietly turn month 13 into January of the next year.
  it('refuses a date that does not exist', () => {
    const nextYear = studioToday().getFullYear() + 1
    expect(isValidSessionDate(`${nextYear - 1}-13-10`)).toBe(false)
    expect(isValidSessionDate(`${nextYear}-02-30`)).toBe(false)
    expect(isValidSessionDate('not-a-date')).toBe(false)
  })
})

describe('anyFieldTooLong', () => {
  it('allows a field at its limit and not one character over', () => {
    expect(anyFieldTooLong({ name: 'a'.repeat(10) }, { name: 10 })).toBe(false)
    expect(anyFieldTooLong({ name: 'a'.repeat(11) }, { name: 10 })).toBe(true)
  })
})

describe('escapeHtml', () => {
  // Everything typed by a stranger goes through this before it is put in an email.
  it('leaves no character that could start a tag, an attribute or an entity', () => {
    expect(escapeHtml(`<a href="x" title='y'> Tom & Jerry`)).toBe('&lt;a href=&quot;x&quot; title=&#039;y&#039;&gt; Tom &amp; Jerry')
    expect(escapeHtml(undefined)).toBe('')
  })
})
