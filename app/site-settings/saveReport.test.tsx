// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react'
import { SiteSettingsClient } from './SiteSettingsClient'

// Saving sends three requests (site settings, gallery presets, email templates). Each can
// succeed or fail on its own, and what Tynnell sees has to say which.

const site = {
  title: 'Tynnell Hollins Photography', tagline: '', email: '', phone: '', instagramUrl: '', facebookUrl: '',
  tiktokUrl: '', pinterestUrl: '', footerBio: '', footerLocation: '', freebieTitle: '', freebieUrl: '', menuCards: [],
}
const presets = { defaultCategory: '', defaultStatus: 'draft', defaultTapedStyle: false, defaultFeatured: false, defaultAllowDownload: false }
const templates = {
  shareSubject: '', shareHeading: '', shareBody: '', shareButtonLabel: '',
  reminderSubject: '', reminderHeading: '', reminderBody: '', reminderButtonLabel: '', reminderDaysBefore: '3',
}

const SITE = '/api/site-settings/save'
const PRESETS = '/api/gallery-presets/save'
const TEMPLATES = '/api/email-templates/save'
const ok = { ok: true, status: 200, json: async () => ({ ok: true }) }
const refused = (status: number, error?: string) => ({ ok: false, status, json: async () => (error ? { error } : {}) })

const fetchMock = vi.fn()
const answer = (replies: Partial<Record<string, unknown>>) =>
  fetchMock.mockImplementation(async (url: string) => replies[url] ?? ok)
const save = () => fireEvent.click(screen.getByRole('button', { name: /^(save changes|saved)$/i }))
const sentTo = (url: string) => fetchMock.mock.calls.filter(([u]) => u === url)

beforeEach(() => vi.stubGlobal('fetch', fetchMock))
afterEach(() => {
  cleanup()
  fetchMock.mockReset()
  vi.unstubAllGlobals()
})

function open(days = '3') {
  render(<SiteSettingsClient initial={site} initialPresets={presets} initialEmailTemplates={{ ...templates, reminderDaysBefore: days }} />)
}

describe('Site Settings, when only part of a save goes through', () => {
  it('says the gallery presets were not saved and that the rest was', async () => {
    answer({ [PRESETS]: refused(500) })
    open()

    save()

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent(/gallery presets/i)
    expect(alert).toHaveTextContent(/everything else was saved/i)
    expect(screen.queryByRole('button', { name: /^saved$/i })).toBeNull()
  })

  it('says the email templates were not saved, with the reason the server gives', async () => {
    answer({ [TEMPLATES]: refused(400, 'Send the reminder between 0 and 365 days before.') })
    open()

    save()

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent(/email templates/i)
    expect(alert).toHaveTextContent('Send the reminder between 0 and 365 days before.')
  })

  it('keeps the reason for a refused site setting', async () => {
    answer({ [SITE]: refused(400, 'The Instagram link must start with https://') })
    open()

    save()

    expect(await screen.findByRole('alert')).toHaveTextContent('The Instagram link must start with https://')
  })
})

describe('Site Settings, closing the tab', () => {
  const closingTabAsks = () => !window.dispatchEvent(new Event('beforeunload', { cancelable: true }))

  it('asks first while changes are unsaved, and not once they are saved', async () => {
    answer({})
    open()
    expect(closingTabAsks()).toBe(false)
    fireEvent.change(screen.getByLabelText('Send Reminder (Days Before Expiry)'), { target: { value: '5' } })
    expect(closingTabAsks()).toBe(true)

    save()

    await screen.findByRole('button', { name: /^saved$/i })
    // The warning is taken away just after "Saved" appears, later still on a busy machine.
    await waitFor(() => expect(closingTabAsks()).toBe(false))
  })
})

describe('Site Settings, the reminder days', () => {
  const typeDays = (value: string) => {
    open('3')
    fireEvent.change(screen.getByLabelText('Send Reminder (Days Before Expiry)'), { target: { value } })
    save()
  }

  // An empty box reads as the number 0, which would send reminders on the last day.
  it.each([
    ['empty', ''],
    ['a fraction', '2.5'],
    ['more than a year', '400'],
  ])('refuses %s without sending anything', async (_what, value) => {
    answer({})
    typeDays(value)

    expect(await screen.findByRole('alert')).toHaveTextContent(/reminder/i)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('sends 0 as the number 0', async () => {
    answer({})
    typeDays('0')

    await waitFor(() => expect(sentTo(TEMPLATES)).toHaveLength(1))
    expect(JSON.parse(sentTo(TEMPLATES)[0][1].body).reminderDaysBefore).toBe(0)
  })
})
