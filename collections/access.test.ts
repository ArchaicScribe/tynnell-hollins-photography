import { describe, it, expect } from 'vitest'
import type { Field, PayloadRequest } from 'payload'
import { FavoriteLists } from './FavoriteLists'
import { Galleries } from './Galleries'
import { Inquiries } from './Inquiries'
import { Pages } from './Pages'
import { Photos } from './Photos'
import { Posts } from './Posts'
import { Projects } from './Projects'
import { Services } from './Services'
import { Users } from './Users'
import { AboutPage } from '@/globals/AboutPage'
import { Availability } from '@/globals/Availability'
import { BookingSettings } from '@/globals/BookingSettings'
import { EmailTemplates } from '@/globals/EmailTemplates'
import { GalleryPresets } from '@/globals/GalleryPresets'
import { HeroSlides } from '@/globals/HeroSlides'
import { SiteConfig } from '@/globals/SiteConfig'
import { SiteDesign } from '@/globals/SiteDesign'

// Payload serves every collection and setting over /api. A rule that is not written means
// "signed in only"; these are the written ones.
const ALL = [
  FavoriteLists, Galleries, Inquiries, Pages, Photos, Posts, Projects, Services, Users,
  AboutPage, Availability, BookingSettings, EmailTemplates, GalleryPresets, HeroSlides, SiteConfig, SiteDesign,
]
const ADMIN_SETTINGS = [Availability, BookingSettings, EmailTemplates, GalleryPresets, SiteConfig, SiteDesign]

type Rule = (args: { req: PayloadRequest; id?: number }) => unknown
const ask = (rule: unknown, user: { id: number; role: string } | null, id?: number) =>
  (rule as Rule)({ req: { user } as unknown as PayloadRequest, id })
const editor = { id: 2, role: 'editor' }

// Galleries hold client names and passwords, favorites lists client emails.
describe('someone signed out', () => {
  it('can read or change nothing through the content API', () => {
    for (const config of ALL) {
      for (const [operation, rule] of Object.entries(config.access ?? {})) {
        expect.soft(ask(rule, null, 1), `${config.slug} ${operation}`).toBe(false)
      }
    }
  })
})

describe('an editor', () => {
  it('cannot read or change the admin-only settings', () => {
    for (const config of ADMIN_SETTINGS) {
      expect.soft(ask(config.access?.read, editor), `${config.slug} read`).toBe(false)
      expect.soft(ask(config.access?.update, editor), `${config.slug} update`).toBe(false)
    }
  })

  it('cannot read or delete the inquiries', () => {
    expect(ask(Inquiries.access?.read, editor)).toBe(false)
    expect(ask(Inquiries.access?.delete, editor, 1)).toBe(false)
  })

  it('cannot add, remove or unlock accounts, or change a role', () => {
    for (const operation of ['create', 'delete', 'unlock'] as const) {
      expect.soft(ask(Users.access?.[operation], editor, 1), operation).toBe(false)
    }
    const role = (Users.fields as Field[]).find((f) => 'name' in f && f.name === 'role') as { access?: { update?: unknown } }
    expect(ask(role.access?.update, editor, 2)).toBe(false)
  })

  // The checkout charges whatever deposit is saved on the service, so changing it changes
  // what every client is charged.
  it('cannot change what a booking deposit costs, though an admin can', () => {
    const deposit = (Services.fields as Field[]).find((f) => 'name' in f && f.name === 'depositAmount') as {
      access?: { create?: unknown; update?: unknown }
    }
    const admin = { id: 1, role: 'admin' }
    for (const operation of ['create', 'update'] as const) {
      expect.soft(ask(deposit.access?.[operation], editor), `editor ${operation}`).toBe(false)
      expect.soft(ask(deposit.access?.[operation], admin), `admin ${operation}`).toBe(true)
    }
  })

  it('sees and changes only their own account', () => {
    for (const operation of ['read', 'update'] as const) {
      expect.soft(ask(Users.access?.[operation], editor, 2), `own ${operation}`).toBe(true)
      expect.soft(ask(Users.access?.[operation], editor, 1), `other ${operation}`).toBe(false)
      expect.soft(ask(Users.access?.[operation], editor), `list ${operation}`).toEqual({ id: { equals: 2 } })
    }
  })
})
