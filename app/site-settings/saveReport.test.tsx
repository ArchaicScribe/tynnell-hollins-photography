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

  it('names every part that failed', async () => {
    answer({ [PRESETS]: refused(500), [TEMPLATES]: refused(500) })
    open()

    save()

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent(/gallery presets/i)
    expect(alert).toHaveTextContent(/email templates/i)
  })

  it('keeps the reason for a refused site setting', async () => {
    answer({ [SITE]: refused(400, 'The Instagram link must start with https://') })
    open()

    save()

    expect(await screen.findByRole('alert')).toHaveTextContent('The Instagram link must start with https://')
  })

  it('shows Saved only when all three went through', async () => {
    answer({})
    open()

    save()

    expect(await screen.findByRole('button', { name: /^saved$/i })).toBeTruthy()
    expect(screen.queryByRole('alert')).toBeNull()
  })
})

describe('Site Settings, the reminder days', () => {
  it.each([
    ['empty', ''],
    ['a negative number', '-1'],
    ['a fraction', '2.5'],
    ['more than a year', '400'],
  ])('refuses %s without sending anything', async (_what, value) => {
    answer({})
    open('3')
    fireEvent.change(screen.getByLabelText('Send Reminder (Days Before Expiry)'), { target: { value } })

    save()

    expect(await screen.findByRole('alert')).toHaveTextContent(/reminder/i)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it.each(['0', '3', '14'])('sends %s days as that number', async (value) => {
    answer({})
    open('3')
    fireEvent.change(screen.getByLabelText('Send Reminder (Days Before Expiry)'), { target: { value } })

    save()

    await waitFor(() => expect(sentTo(TEMPLATES)).toHaveLength(1))
    expect(JSON.parse(sentTo(TEMPLATES)[0][1].body).reminderDaysBefore).toBe(Number(value))
  })
})
